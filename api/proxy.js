export default async function handler(req, res) {
  // السماح للمشغلات بتشغيل البث من أي موقع (CORS)
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    const protocol = req.headers["x-forwarded-proto"] || "https";
    const host = req.headers.host;
    const proxyOrigin = `${protocol}://${host}`;

    const { id, target } = req.query;

    // 1. تمرير مقاطع الفيديو (.ts) ومفاتيح التشفير (.key) عبر البروكسي
    if (target) {
      const targetDecoded = decodeURIComponent(target);
      const segResponse = await fetch(targetDecoded, {
        headers: { "User-Agent": "VAVOO/2.6" }
      });

      const contentType = segResponse.headers.get("content-type") || "";
      if (targetDecoded.includes(".m3u8") || contentType.includes("mpegurl")) {
        const subText = await segResponse.text();
        const rewritten = rewriteM3u8(subText, segResponse.url, proxyOrigin);
        res.setHeader("Content-Type", "application/vnd.apple.mpegurl");
        return res.status(200).send(rewritten);
      }

      if (contentType) res.setHeader("Content-Type", contentType);
      const arrayBuffer = await segResponse.arrayBuffer();
      return res.status(segResponse.status).send(Buffer.from(arrayBuffer));
    }

    // 2. قائمة القنوات المخفية (ضع روابطك هنا ولن يراها أحد)
    const channels = {
      "": "",
      "19780215": ""
    };
const channels = {
     "19780214": "https://geil.to/live/resolve?language=en&url=https://geil.to/live/play/2155997443",
      "19780215": "https://geil.to/live/resolve?language=en&url=https://geil.to/live/play/235859680",
      "19780216": "https://geil.to/live/resolve?language=en&url=https://geil.to/live/play/1789195916",
      "19780217": "https://geil.to/live/resolve?language=en&url=https://geil.to/live/play/1555669023",
      "19780218": "https://geil.to/live/resolve?language=en&url=https://geil.to/live/play/1271051356",
      "19780219": "https://geil.to/live/resolve?language=en&url=https://geil.to/live/play/2319769626",
      "19780220": "https://geil.to/live/resolve?language=en&url=https://geil.to/live/play/1190060164",
      "19780221": "https://geil.to/live/resolve?language=en&url=https://geil.to/live/play/2681139752",
      "19780222": "https://geil.to/live/resolve?language=en&url=https://geil.to/live/play/1399124662"
    };
    const channelId = id || "1";
    const resolveUrl = channels[channelId];

    if (!resolveUrl) {
      return res.status(404).send("القناة غير موجودة");
    }

    // 3. جلب مفتاح البث (Signature) تلقائياً
    const authRes = await fetch("https://vavoo.tv", {
      method: "POST",
      headers: {
        "User-Agent": "VAVOO/2.6",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        vec: "9028374982374982374982374"
      })
    });
    const authData = await authRes.json();
    const signature = authData?.response?.signed || "";

    // 4. الاتصال برابط القناة مع إرفاق المفتاح
    const apiRes = await fetch(resolveUrl, {
      headers: {
        "User-Agent": "VAVOO/2.6",
        "mediahubmx-signature": signature
      }
    });

    const responseText = await apiRes.text();
    let finalM3u8Text = "";
    let finalBaseUrl = apiRes.url;

    if (responseText.trim().startsWith("#EXTM3U")) {
      finalM3u8Text = responseText;
    } else {
      const data = JSON.parse(responseText);
      if (!data.url) return res.status(500).send("لم يتم العثور على رابط البث");

      const m3u8Res = await fetch(data.url, {
        headers: { "User-Agent": "VAVOO/2.6" }
      });
      finalM3u8Text = await m3u8Res.text();
      finalBaseUrl = m3u8Res.url;
    }

    // 5. إعادة كتابة الروابط الداخلية لإخفاء السيرفر الأصلي
    const rewrittenPlaylist = rewriteM3u8(finalM3u8Text, finalBaseUrl, proxyOrigin);
    res.setHeader("Content-Type", "application/vnd.apple.mpegurl");
    return res.status(200).send(rewrittenPlaylist);

  } catch (err) {
    return res.status(500).send(`خطأ في السيرفر: ${err.message}`);
  }
}

function rewriteM3u8(m3u8Text, baseUrlString, proxyOrigin) {
  const baseUrl = new URL(baseUrlString);
  return m3u8Text.split("\n").map(line => {
    const trimmed = line.trim();
    if (!trimmed) return line;

    // تمرير مفتاح التشفير (#EXT-X-KEY) عبر Vercel
    if (trimmed.startsWith("#EXT-X-KEY") && trimmed.includes('URI="')) {
      return trimmed.replace(/URI="([^"]+)"/, (match, keyUri) => {
        const absoluteKeyUrl = new URL(keyUri, baseUrl).href;
        return `URI="${proxyOrigin}/api/proxy?target=${encodeURIComponent(absoluteKeyUrl)}"`;
      });
    }

    // تمرير روابط المقاطع (.ts) عبر Vercel
    if (!trimmed.startsWith("#")) {
      const absoluteUrl = new URL(trimmed, baseUrl).href;
      return `${proxyOrigin}/api/proxy?target=${encodeURIComponent(absoluteUrl)}`;
    }

    return line;
  }).join("\n");
}
