# Valódi fotófelismerés beállítása

A fotófelismeréshez egy AI-szolgáltatás és egy kis szerveroldali végpont szükséges. A szerveroldali végpont azért kell, hogy a Google API-kulcs ne kerüljön bele a nyilvános alkalmazásba.

## 1. Google AI API-kulcs

1. Nyisd meg a [Google AI Studio API-kulcsok oldalát](https://aistudio.google.com/apikey), és jelentkezz be Google-fiókkal.
2. Hozz létre egy API-kulcsot.
3. Nézd meg az aktuális használati korlátokat és díjakat. Ne küldd el a kulcsot üzenetben, és ne illeszd be a GitHub-kódba.

## 2. A szerveroldali végpont

1. Hozz létre egy Cloudflare-fiókot, majd a **Workers & Pages** résznél egy új Workert.
2. Másold be a `worker/index.js` fájl tartalmát, és telepítsd a Workert.
3. A Worker beállításainál adj hozzá egy titkos változót: `GEMINI_API_KEY`. Az értékhez a Google-tól kapott kulcsot add meg; **Secret** típust válassz.
4. Adj hozzá egy sima változót `ALLOWED_ORIGIN` néven ezzel az értékkel: `https://horvathluca43-collab.github.io`.
5. A Worker címe például `https://valami.workers.dev` lesz. A végpont címe ennek a `/analyze` végű változata, például `https://valami.workers.dev/analyze`.

## 3. Az app összekötése

Az app webes változatát újra kell építeni az előbbi végpont címe segítségével: a build során az `EXPO_PUBLIC_AI_ENDPOINT` változó értéke legyen a teljes `/analyze` cím. Ezután az új webes buildet kell feltölteni a GitHub Pages `docs/` mappájába. Amíg ez nincs elvégezve, az app nem tud valódi felismerést végezni.

Az AI becslést ad, nem garantált tápértékadatot; a felismerés után megjelenő mezőket mindig ellenőrizd, különösen csomagolt élelmiszernél. A fotó feldolgozásra elküldésre kerül a Google szolgáltatásának. Az API használata díjköteles lehet.
