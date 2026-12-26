
      export default {
  async fetch(request) {
    try {
      const workerUrl = new URL(request.url);
      const proxyTarget = workerUrl.searchParams.get("target");

      // استخدام User-Agent فقط تماماً مثل البروكسي العادي
      const simpleHeaders = {
        "User-Agent": "VAVOO/2.6"
      };

      // 1. تمرير المقاطع والقوائم الفرعية ومفاتيح التشفير
      if (proxyTarget) {
        const targetDecoded = decodeURIComponent(proxyTarget);
        const segResponse = await fetch(targetDecoded, {
          headers: simpleHeaders
        });

        const contentType = segResponse.headers.get("content-type") || "";
        if (targetDecoded.includes(".m3u8") || contentType.includes("mpegurl") || contentType.includes("x-mpegurl")) {
          const subText = await segResponse.text();
          return processM3u8(subText, segResponse.url, workerUrl.origin);
        }

        const segHeaders = new Headers(segResponse.headers);
        segHeaders.set("Access-Control-Allow-Origin", "*");
        return new Response(segResponse.body, {
          status: segResponse.status,
          headers: segHeaders
        });
      }

      // 2. استخراج رقم القناة (?id=19780222 أو /19780222.m3u8)
      let id = workerUrl.searchParams.get("id");
      if (!id) {
        const cleanPath = workerUrl.pathname.replace(/^\/+|\/+$/g, "").replace(".m3u8", "");
        if (cleanPath && !cleanPath.includes("/")) {
          id = cleanPath;
        }
      }

      // 3. قائمة القنوات المخفية
      const channels = {
      
      "19780213": "https%3A%2F%2Fgeil.to%2Flive%2Fresolve%3Flanguage%3Den%26url%3Dhttps://geil.to/live/play/849681587 ",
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

      const resolveUrl = channels[id];
      if (!resolveUrl) {
        return new Response("القناة غير موجودة", { status: 404 });
      }

      // 4. جلب بيانات القناة
      const apiRes = await fetch(resolveUrl, {
        headers: simpleHeaders
      });

      const responseText = await apiRes.text();
      let realM3u8Url = apiRes.url;

      if (responseText.trim().startsWith("#EXTM3U")) {
        return processM3u8(responseText, realM3u8Url, workerUrl.origin);
      } else {
        const data = JSON.parse(responseText);
        if (!data.url) {
          return new Response("لم يتم العثور على رابط البث", { status: 500 });
        }
        const m3u8Res = await fetch(data.url, {
          headers: simpleHeaders
        });
        const m3u8Text = await m3u8Res.text();
        return processM3u8(m3u8Text, m3u8Res.url, workerUrl.origin);
      }

    } catch (err) {
      return new Response(`خطأ: ${err.message}`, { status: 500 });
    }
  }
};

function processM3u8(m3u8Text, baseUrlString, workerOrigin) {
  const baseUrl = new URL(baseUrlString);
  const lines = m3u8Text.split("\n").map(line => {
    const trimmed = line.trim();
    if (!trimmed) return line;

    if (trimmed.startsWith("#EXT-X-KEY") && trimmed.includes('URI="')) {
      return trimmed.replace(/URI="([^"]+)"/, (match, keyUri) => {
        const absoluteKeyUrl = new URL(keyUri, baseUrl).href;
        return `URI="${workerOrigin}/?target=${encodeURIComponent(absoluteKeyUrl)}"`;
      });
    }

    if (!trimmed.startsWith("#")) {
      const absoluteUrl = new URL(trimmed, baseUrl).href;
      return `${workerOrigin}/?target=${encodeURIComponent(absoluteUrl)}`;
    }

    return line;
  });

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "application/vnd.apple.mpegurl",
      "Access-Control-Allow-Origin": "*"
    }
  });
}
