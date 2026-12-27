const DEFAULT_ALLOWED_ORIGIN = 'https://horvathluca43-collab.github.io';
const MAX_IMAGE_BASE64_LENGTH = 7_000_000;
const SUPPORTED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

function jsonResponse(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    },
  });
}

function validEstimate(estimate) {
  return (
    estimate &&
    typeof estimate.isFood === 'boolean' &&
    typeof estimate.name === 'string' &&
    estimate.name.trim().length > 0 &&
    estimate.name.length <= 120 &&
    ['grams', 'calories', 'protein', 'carbs', 'fat'].every(
      (key) =>
        typeof estimate[key] === 'number' &&
        Number.isFinite(estimate[key]) &&
        estimate[key] >= 0,
    )
  );
}

function aiErrorMessage(status) {
  if (status === 400) {
    return 'A Google AI elutasította a kérést (400). Lehet, hogy nem támogatja a fotó formátumát; próbálj új képet készíteni.';
  }
  if (status === 401 || status === 403) {
    return 'A Google AI hozzáférési kulcsa hibás, vagy nincs jogosultsága a szolgáltatáshoz.';
  }
  if (status === 404) {
    return 'A beállított Google AI modell nem érhető el.';
  }
  if (status === 429) {
    return 'A Google AI használati kerete vagy kérési korlátja elfogyott. Próbáld később.';
  }
  return `A Google AI szolgáltatás hibát adott (HTTP ${status}). Próbáld később.`;
}

export default {
  async fetch(request, env) {
    const requestOrigin = request.headers.get('Origin');
    const allowedOrigin = env.ALLOWED_ORIGIN || DEFAULT_ALLOWED_ORIGIN;
    const responseOrigin = requestOrigin || '*';

    if (requestOrigin && requestOrigin !== allowedOrigin) {
      return jsonResponse({ error: 'Ez az alkalmazás nem jogosult a szolgáltatás használatára.' }, 403, allowedOrigin);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': responseOrigin,
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
          'Vary': 'Origin',
        },
      });
    }

    const url = new URL(request.url);
    if (request.method !== 'POST' || url.pathname !== '/analyze') {
      return jsonResponse({ error: 'Nem található ez a végpont.' }, 404, allowedOrigin);
    }

    const contentLength = Number(request.headers.get('Content-Length') || 0);
    if (contentLength > 7_500_000) {
      return jsonResponse({ error: 'A fotó túl nagy.' }, 413, allowedOrigin);
    }

    if (!env.GEMINI_API_KEY) {
      return jsonResponse({ error: 'Az AI-szolgáltatás kulcsa nincs beállítva.' }, 503, allowedOrigin);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Hibás kérés.' }, 400, allowedOrigin);
    }

    const imageBase64 = body?.imageBase64;
    const mimeType = body?.mimeType;
    if (
      typeof imageBase64 !== 'string' ||
      imageBase64.length === 0 ||
      imageBase64.length > MAX_IMAGE_BASE64_LENGTH ||
      typeof mimeType !== 'string' ||
      !SUPPORTED_IMAGE_TYPES.has(mimeType)
    ) {
      return jsonResponse({ error: 'A fotó formátuma vagy mérete nem támogatott.' }, 400, allowedOrigin);
    }

    let aiResponse;
    try {
      aiResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL || 'gemini-2.5-flash'}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': env.GEMINI_API_KEY,
          },
          body: JSON.stringify({
            contents: [{
              parts: [
                {
                  text: 'Identify the edible food in this photo. Pay attention to small individually wrapped items such as candy; do not mistake packaging, a table, or an imagined dish for the food. If the food cannot be identified with reasonable confidence, set isFood to false. Estimate the edible amount shown and nutrition for that amount, not per 100 g. Return only the requested JSON.',
                },
                { inline_data: { mime_type: mimeType, data: imageBase64 } },
              ],
            }],
            generationConfig: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: 'OBJECT',
                properties: {
                  isFood: { type: 'BOOLEAN' },
                  name: { type: 'STRING' },
                  grams: { type: 'NUMBER' },
                  calories: { type: 'NUMBER' },
                  protein: { type: 'NUMBER' },
                  carbs: { type: 'NUMBER' },
                  fat: { type: 'NUMBER' },
                },
                required: ['isFood', 'name', 'grams', 'calories', 'protein', 'carbs', 'fat'],
              },
            },
          }),
        },
      );
    } catch {
      return jsonResponse({ error: 'Nem sikerült elérni az AI-szolgáltatást.' }, 502, allowedOrigin);
    }

    if (!aiResponse.ok) {
      console.error('Gemini API request failed', { status: aiResponse.status });
      return jsonResponse({ error: aiErrorMessage(aiResponse.status) }, 502, allowedOrigin);
    }

    let estimate;
    try {
      const result = await aiResponse.json();
      const text = result.candidates?.[0]?.content?.parts?.find((part) => part.text)?.text;
      estimate = JSON.parse(text);
    } catch {
      return jsonResponse({ error: 'Az AI nem adott értelmezhető választ.' }, 502, allowedOrigin);
    }

    if (!validEstimate(estimate)) {
      return jsonResponse({ error: 'Az AI válasza hiányos volt; próbálj új fotót készíteni.' }, 502, allowedOrigin);
    }

    if (!estimate.isFood) {
      return jsonResponse({ error: 'Nem sikerült biztosan felismerni az ételt. Próbálj közelebbi, élesebb fotót.' }, 422, allowedOrigin);
    }

    return jsonResponse({
      isFood: true,
      name: estimate.name.trim(),
      grams: Math.min(estimate.grams, 10000),
      calories: Math.min(estimate.calories, 20000),
      protein: Math.min(estimate.protein, 5000),
      carbs: Math.min(estimate.carbs, 5000),
      fat: Math.min(estimate.fat, 5000),
    }, 200, allowedOrigin);
  },
};
