# cielab-bead-pattern-ts

**English** | [日本語](README.ja.md) | [繁體中文](README.zh-TW.md)


Pure TypeScript browser-side **fuse bead (Perler, Hama Midi, Artkal S) and DMC cross-stitch** pattern generator:

- **Perceptual CIELAB color quantization:** Converts sRGB pixels into CIE L*a*b* and matches against real purchasable brand palettes (48 Perler, 40 Hama Midi, 44 Artkal S, 40 DMC floss SKUs) instead of washed-out RGB distance.
- **Frequency-based max-color palette cap (6 to 32 colors):** Prunes stray 1-bead colors and re-quantizes cleanly onto the top N palette colors, with optional Floyd-Steinberg error-diffusion dithering.
- **29x29 pegboard tiling & shopping BOM:** Calculates exact interlocking pegboard counts and per-SKU bead counts exported as CSV.
- **True 1:1 mm multi-page A4 underlay PDF:** Pure-TypeScript vector PDF writer with 5.0 mm (Midi) or 2.6 mm (Mini) pitch, 50 mm verification ruler, cell symbols/codes, and full ZIP bundle via `fflate`.

## Try it live in your browser (free, zero uploads)

- **Convert any photo or PNG into a 1:1 bead or cross-stitch pattern (free):** [Almighty Image to Bead Pattern](https://almighty.you/image-to-bead-pattern) ([日本語](https://almighty.you/ja/image-to-bead-pattern) / [Deutsch](https://almighty.you/de/image-to-bead-pattern) / [한국어](https://almighty.you/ko/image-to-bead-pattern))
- **Generate a clean character and full bead pattern pack from a photo or prompt ($5, preview first):** [Almighty Bead Pattern Maker](https://almighty.you/bead-pattern-maker)
- **Tool comparison:** [Perler & Hama Bead Pattern Makers Compared](https://almighty.you/blog/perler-and-hama-bead-pattern-makers-compared)

## Related open-source craft geometry libraries

- [acrylic-standee-cutline-ts](https://github.com/founden-bot/acrylic-standee-cutline-ts) (2D EDT, Marching Squares `#FF00FF` CutContour & choked white-ink mask)
- [papercraft-unfolder-ts](https://github.com/founden-bot/papercraft-unfolder-ts) (0% edge-distortion rigid 2D papercraft mesh unfolder)
- [mesh-to-plush-pattern](https://github.com/founden-bot/mesh-to-plush-pattern) (ARAP 3D-to-2D plush sewing pattern unfolder)

## License

MIT

## Almighty 3D REST API & OpenAPI 3.1

Generate rigged 3D characters (`VRM`, `FBX`, `PMX`, `GLB`), PBR 3D models (`GLB`, `USDZ`, `STL`), auto-rigging, PBR retexturing, or run free synchronous 3D format conversion programmatically via Almighty's unified REST API: [API Reference](https://almighty.you/docs/api) | [API Key Console](https://almighty.you/app/api) | [OpenAPI 3.1](https://almighty.you/openapi.json).
