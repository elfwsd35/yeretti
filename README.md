# Yeretti

**Something happened here.** An anonymous memory map: every light on the globe is a moment someone lived there.

> Work in progress. The interactive night globe is in place. The street map, memories and moderation are next.

## Run locally

Requires Node.js 22.22 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the client with hot reload |
| `npm run build` | Type-checks and builds the client |
| `npm run typecheck` | Type-checks only |
| `npm run lint` | Runs ESLint |
| `node scripts/build-land-texture.mjs` | Rebuilds the coastline textures (only needed if the source data changes) |

## Credits

- City light data is derived from [GeoNames](https://www.geonames.org/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Coastlines come from [Natural Earth](https://www.naturalearthdata.com/) (public domain)
- Newsreader and Instrument Sans are licensed under the SIL Open Font License
