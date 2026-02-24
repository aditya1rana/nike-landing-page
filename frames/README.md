# Cheetah Animation Frames

Place your 242 cheetah/tiger animation frames here with this naming convention:

```
ezgif-frame-001.jpg
ezgif-frame-002.jpg
...
ezgif-frame-242.jpg
```

## How to get frames

1. Use a tool like [ezgif.com](https://ezgif.com/split) to split your GIF/video into frames
2. Export as JPG, minimum 1920x1080 recommended
3. Name them `ezgif-frame-001.jpg` through `ezgif-frame-242.jpg`
4. Place them in this `frames/` folder

## Without frames

The page works perfectly without frames using the **procedural cheetah fallback** — 
a canvas-drawn animated cheetah silhouette that runs across the screen as you scroll.

To use real frames, simply add the JPG files here and reload the page.
The `TigerExperience` class will auto-detect them.
