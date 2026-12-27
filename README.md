# Calorie Tracker

A cross-platform calorie and nutrition tracker built with Expo and React Native. Log meals, scan product barcodes, track daily calories and macronutrients, and calculate personalized calorie and weight-loss goals.

## Features

- Daily calorie and macronutrient tracking
- Manual meal logging by name, weight, calories, protein, carbohydrates, and fat
- Product barcode lookup through Open Food Facts
- Calorie-goal estimates based on profile, activity, and weight-loss pace
- Installable web app support for iPhone home screens

Food photo recognition needs a separately configured `EXPO_PUBLIC_AI_ENDPOINT`. Without it, the photo action uses demo values and does not perform real AI recognition. Meal and profile data are stored on the current device; account sign-in and cloud sync are not configured.

## Run locally

```sh
npm install
npm start
```

## Build the web app

```sh
npm run build:pwa
cp -R dist/. docs/
touch docs/.nojekyll
```

The static web export is written to `dist/`. To publish it with GitHub Pages for this repository, copy the export into `docs/`, keep `.nojekyll` in that folder, then select **Settings → Pages → Deploy from a branch → `main` → `/docs`**.
