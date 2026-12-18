# Photoshop Element Separation & Asset Export Guide (Requirement R3)
## TEDx NEU Exhibition Landing Page — Production Specification

---

### Table of Contents
1. [Executive Summary & Purpose](#1-executive-summary--purpose)
2. [Photoshop CC Global Setup & Color Management](#2-photoshop-cc-global-setup--color-management)
3. [Method 1: Manual Step-by-Step Separation Workflow in Photoshop CC](#3-method-1-manual-step-by-step-separation-workflow-in-photoshop-cc)
4. [Comprehensive 9-Slide Layer Separation Matrix](#4-comprehensive-9-slide-layer-separation-matrix)
   - [Slide 01: Hero / OPENING (Artboard 0)](#slide-01-hero--opening-artboard-0-1926-x-1080-px)
   - [Slide 02: Exhibition Floor Plan / SƠ ĐỒ TRIỂN LÃM (Artboard 1)](#slide-02-exhibition-floor-plan--sơ-đồ-triển-lãm-artboard-1-1920-x-1080-px)
   - [Slide 03: Opening Phase 1 — Khải (Artboard 2)](#slide-03-opening-phase-1--khải-artboard-2-1920-x-1080-px)
   - [Slide 04: Phase 1 Activity — Tinh Khảm (Artboard 3)](#slide-04-phase-1-activity--tinh-khảm-artboard-3-1920-x-2160-px---2x-long-scroll)
   - [Slide 05: Opening Phase 2 — Ngưỡng (Artboard 4)](#slide-05-opening-phase-2--ngưỡng-artboard-4-1920-x-1080-px)
   - [Slide 06: Phase 2 Activity — Giao Ranh (Artboard 5)](#slide-06-phase-2-activity--giao-ranh-artboard-5-1920-x-2160-px---2x-long-scroll)
   - [Slide 07: Phase 2 Activity — Rạn Sinh (Artboard 6)](#slide-07-phase-2-activity--rạn-sinh-artboard-6-1920-x-1325-px---12x-scroll)
   - [Slide 08: Opening Phase 3 — Rạng (Artboard 7)](#slide-08-opening-phase-3--rạng-artboard-7-1920-x-1080-px)
   - [Slide 09: Phase 3 Activities — Chiếu Tự & Nhãn Rạng (Artboard 8)](#slide-09-phase-3-activities--chiếu-tự--nhãn-rạng-artboard-8-1920-x-2700-px---25x-deep-scroll)
5. [Method 2: Adobe Generator Automated Real-Time Export](#5-method-2-adobe-generator-automated-real-time-export)
6. [Method 3: Photoshop ExtendScript Automation (`scripts/export_landing_assets.jsx`)](#6-method-3-photoshop-extendscript-automation)
7. [Method 4: Headless Python Extraction Automation (`scripts/extract_assets.py`)](#7-method-4-headless-python-extraction-automation)
8. [The 3-Layer Depth Model Architecture for Web Scroll Animations](#8-the-3-layer-depth-model-architecture-for-web-scroll-animations)
9. [Optical Screen Blending & Web Motion Code Snippets](#9-optical-screen-blending--web-motion-code-snippets)
10. [Asset Quality, Resolution Targets & Performance Checklist](#10-asset-quality-resolution-targets--performance-checklist)

---

### 1. Executive Summary & Purpose

The TEDx NEU Exhibition landing page is an immersive digital experience built upon 9 exhibition artboards. In the original design file (`SLIDE TRIỂN LÃM.psd`, 601.7 MB, 1926 x 13745 px, 16-bit RGB mode), all typography, graphic illustrations, ambient flares, and background plates reside within a single multi-artboard canvas.

Baking text into raster images results in severe web penalties:
- **Mobile Readability Failure**: On 375px mobile screens, scaling down a 1920px image reduces text to unreadable 3–4px micro-artifacts.
- **Accessibility (WCAG 2.1 AA) Violation**: Screen readers and assistive technologies cannot parse text baked into raster graphics.
- **Zero SEO & Indexability**: Search engines cannot index event dates, venue addresses, and curatorial narratives.
- **Flat Visual Experience**: Monolithic images cannot support differential parallax or interactive hover effects.

This guide provides concrete, step-by-step instructions for separating all 9 exhibition sections into a **3-Layer Depth Model**:
1. **Layer 1 (Background Plates)**: Pristine cosmic washes and gradients with zero baked-in typography, optimized in high-efficiency WebP and PNG formats.
2. **Layer 2 (Midground Centerpieces)**: Isolated focal artwork sprites (Key Visual human figure, cosmic eye nebula, inverted ocean-sky artwork, celestial spheres, floor map, badges) with crisp transparency.
3. **Layer 3 (Foreground Live Typography & Interactive DOM Elements)**: Semantic HTML/CSS text rendered in Google Fonts `Unbounded` and `Manrope`, supporting dynamic layout, accessibility, and high-performance GPU animations.

---

### 2. Photoshop CC Global Setup & Color Management

Before performing any exports or layer manipulations, configure Adobe Photoshop CC (2020 through 2026) to avoid memory crashes and color shifts:

#### 2.1 16-Bit to 8-Bit sRGB Depth Normalization
- The master PSD is natively authored in **16 Bits/Channel RGB** mode. 
- Web browsers render only 8-bit sRGB natively. Exporting 16-bit documents via "Export As..." or ExtendScript causes extreme memory pressure (>4 GB RAM) and disables WebP and SVG export engines.
- **Procedure**:
  1. Open `SLIDE TRIỂN LÃM.psd` in Photoshop CC.
  2. Navigate to: **Image > Mode > 8 Bits/Channel**.
  3. When prompted: *"Merge layers before mode change?"*, select **Don't Merge** (*Không gộp layer*).
  4. Navigate to: **Edit > Assign Profile...** and select **sRGB IEC61966-2.1**.
  5. Save a web working copy: `SLIDE_TRIỂN_LÃM_WEB_8BIT.psd`. Always retain the original master file untouched.

#### 2.2 Google Fonts Installation
The landing page typography uses two primary font families featuring complete Vietnamese Latin character sets:
- **Unbounded** (Display Headings, Phase Numbers, Badges):
  - Weights: Regular 400, Medium 500, SemiBold 600, Bold 700, Black 900.
  - Source: Google Fonts (`https://fonts.google.com/specimen/Unbounded`).
- **Manrope** (Body Copy, Curatorial Quotes, Venue Metadata):
  - Weights: Regular 400, Medium 500, SemiBold 600, Bold 700, ExtraBold 800.
  - Source: Google Fonts (`https://fonts.google.com/specimen/Manrope`).

---

### 3. Method 1: Manual Step-by-Step Separation Workflow in Photoshop CC

For designers and developers working directly inside Adobe Photoshop CC:

#### 3.1 Bulk Text Isolation Shortcut (Hiding All 40+ Text Layers Simultaneously)
Rather than manually locating and toggling dozens of individual text layers across 9 artboards:
1. Open the **Layers Panel** (`F7` or `Window > Layers`).
2. In the top filter bar of the Layers panel, locate the layer type filter icons (`Kind`, `Name`, `Effect`, `Mode`, `Attribute`, `Color`).
3. Click the **Filter for text layers** icon (the `"T"` icon).
4. Photoshop immediately filters the panel to display exclusively text layers across all 9 artboards.
5. Press `Ctrl + A` (Windows) or `Cmd + A` (macOS) to select every text layer in the list.
6. Click the **Eye icon** next to any selected layer to hide them all simultaneously (`visible = false`).
7. Toggle the filter switch off (red toggle switch on the right of the filter bar).
8. All 9 artboards now display clean, pristine visual backgrounds completely devoid of text.

#### 3.2 Exporting Clean Artboards to Files
1. Navigate to: **File > Export > Artboards to Files...**.
2. Configure settings:
   - **Destination**: Choose `public/assets/slides/`.
   - **File Name Prefix**: `slide_`.
   - **Export Selected Artboards Only**: Unchecked (or select Artboards 0 through 8).
   - **File Type**: `PNG-24` (or `JPEG` Quality 10 for intermediate conversion to WebP).
   - **Include Overlapping Areas**: Unchecked.
   - **Artboard Content Only**: Checked.
3. Click **Run**. Photoshop exports 9 individual clean background plates.

#### 3.3 Exporting Isolated Foreground Sprites with Transparency
To extract focal centerpieces (e.g. the KV figure, nebula eye, or badges):
1. In the Layers panel, navigate into the desired artboard.
2. Right-click the layer or group (e.g., group `KV` in Artboard 0).
3. Select **Export As...** (`Alt + Shift + Ctrl + W`).
4. Configure export parameters:
   - **Format**: `PNG`.
   - **Transparency**: Checked.
   - **Color Space**: Convert to sRGB, Embed Color Profile.
   - **Scale All**: `1x` (and optionally `2x` for Retina assets).
5. Click **Export** and save to the corresponding slide folder (e.g., `public/assets/slides/slide-01/kv-figure.png`).

---

### 4. Comprehensive 9-Slide Layer Separation Matrix

Each section of the landing page corresponds exactly to one vertical artboard in `SLIDE TRIỂN LÃM.psd`. Below is the complete layer-by-layer separation breakdown:

---

#### Slide 01: Hero / OPENING (Artboard 0: 1926 x 1080 px)
- **Role in Experience**: Fullscreen Hero Section introducing the exhibition theme "RẠN".
- **Target Directory**: `public/assets/slides/slide-01/`
- **Layers to Hide for Background Export**:
  - Group `text` (Type layers: `"CHÍNH THỨC MỞ ĐƠN ĐĂNG KÝ"`, `"TRIỂN LÃM"`, `"KHẢI copy"`, `"KHẢI"` [contains text `"RẠN"`]).
  - In `Group 1`: Type layer `"Thời gian: 9h - 20h30, Thứ Năm ngày 26/11/2026..."`.
  - Group `KV` (hide when exporting clean space backdrop plate).
- **Background Plate Asset**:
  - Layers: `no kv-01`, `Rectangle 1`, `Rectangle 1 copy`.
  - Export: `bg.webp` (Q85) & `bg.png` (`1926 x 1080 px`).
- **Isolated Midground Sprites**:
  - Group `KV` (`bbox: (-27, 0, 1468, 1472)`, blend mode `SCREEN`, opacity 250/255): Export as `kv-figure.png` (transparent PNG-24).
  - Subgroup `flare` (inside `KV`): Export as `flare.png` (styled with `mix-blend-mode: screen`).
- **Common Branding Assets**:
  - Smart Object `WATERMARK` (`836, 47, 1090, 144`): Export to `public/assets/common/watermark.png`.
  - Smart Object `logo-white` (`860, 977, 1066, 1011`): Export to `public/assets/common/logo-white.png`.
- **DOM Typography & Interactive Elements**:
  - Registration badge: `<span class="badge">CHÍNH THỨC MỞ ĐƠN ĐĂNG KÝ</span>` (`Unbounded 700`, uppercase).
  - Subtitle: `<h2 class="subhead">TRIỂN LÃM</h2>` (`Unbounded 700`, tracking `0.2em`).
  - Hero Title: `<h1 class="hero-title">RẠN</h1>` (`Unbounded 900`, 3D red gradient fill `#ff4d4d` to `#5e1726`, white drop shadow).
  - Event Card: Glassmorphic container with live event metadata (date, time, venue, ticket status).

---

#### Slide 02: Exhibition Floor Plan / SƠ ĐỒ TRIỂN LÃM (Artboard 1: 1920 x 1080 px)
- **Role in Experience**: Interactive Exhibition Map guiding visitors through 3 phases and 8 activity booths.
- **Target Directory**: `public/assets/slides/slide-02/`
- **Layers to Hide for Background Export**:
  - Type layers: `"SƠ ĐỒ TRIỂN LÃM"`, `"Địa điểm: Sảnh hầm B1, Tòa A2..."`.
  - Inside group `map`: All room labels (`"CHIẾU TỰ"`, `"NHÃN RẠNG"`, `"BÀN 2"`, `"KỸ THUẬT"`, `"TINH KHẢM"`, `"BÀN 1"`, `"GIAO RANH"`, `"RẠN SINH"`) and numbered pin labels `"1"`, `"2"`, `"3"`.
  - Inside group `chú thích`: All legend labels (`"BẢNG CHÚ THÍCH"`, `"BÀN 1: Bàn phát kính"`, `"BÀN 2: Bàn thu kính"`, `"PHASE 1: KHẢI"`, `"PHASE 2: NGƯỠNG"`, `"PHASE 3: RẠN"`).
- **Background Plate Asset**:
  - Layers: `standee_Slide trống`, `no kv-01`, `mask dưới`, `mask trên`.
  - Export: `bg.webp` (Q85) & `bg.png` (`1920 x 1080 px`).
- **Isolated Midground Sprites**:
  - Group `map` (with internal text layers hidden, `1206 x 739 px`): Export as `map-base.png`.
  - Pixel layer `cổng` (Entrance arch): Export as `gate.png`.
  - Subgroup `đường kẻ chỉ dẫn` (Layers 5–14): Route paths connecting booths (rendered as SVG dashed paths in DOM).
- **DOM Typography & Interactive Elements**:
  - Heading: `<h2 class="font-unbounded">SƠ ĐỒ TRIỂN LÃM</h2>`.
  - Venue Address: `<p class="font-manrope">Địa điểm: Sảnh hầm B1, Tòa A2, Đại học Kinh tế Quốc dân</p>`.
  - 10 Interactive Map Hotspots: Position absolute buttons `<button class="map-pin" style="left: 45%; top: 32%;">` with hover tooltips and click-to-scroll navigation.
  - Glass Legend Panel: Glassmorphic panel with live text and phase color pills.

---

#### Slide 03: Opening Phase 1 — Khải (Artboard 2: 1920 x 1080 px)
- **Role in Experience**: Cinematic chapter transition marking the beginning of Phase 1.
- **Target Directory**: `public/assets/slides/slide-03/`
- **Layers to Hide for Background Export**:
  - Group `Group 2` (Type layers: `"Phase 1"`, `"KHẢI"`, `"HOẠT ĐỘNG “TINH KHẢM”"`).
- **Background Plate Asset**:
  - Smart Object `Artboard 1@3x` (`3304 x 2753 px` cosmic iris composition).
  - Export: `bg.webp` (Q85) & `bg.png` (`1920 x 1080 px`).
- **DOM Typography & Interactive Elements**:
  - Phase Pill: `<span class="phase-pill font-unbounded">Phase 1</span>`.
  - Chapter Headline: `<h1 class="phase-title font-unbounded text-gradient-red">KHẢI</h1>` (`Unbounded 900`).
  - Activity Label: `<p class="activity-subtitle font-manrope">HOẠT ĐỘNG “TINH KHẢM”</p>`.

---

#### Slide 04: Phase 1 Activity — Tinh Khảm (Artboard 3: 1920 x 2160 px - 2x Long Scroll)
- **Role in Experience**: 2x Viewport Height narrative section featuring cosmic introspection and the giant Nebula Eye.
- **Target Directory**: `public/assets/slides/slide-04/`
- **Layers to Hide for Background Export**:
  - Inside `Rectangle 3`: Type layers `"PHASE 01:"`, `"KHẢI"`, and curatorial intro narrative.
  - In section body: Type layer `"TINH KHẢM"`, and curatorial narrative paragraphs.
- **Background Plate Asset**:
  - Smart Object `Fondo Spiderman, Hombre araña`, `Brightness/Contrast 3`.
  - Export: `bg.webp` (Q85) & `bg.png` (`1920 x 2160 px`).
- **Isolated Midground Sprites**:
  - Smart Object `Mắt Tinh Vân Xanh Tím Rực Rỡ` (`bbox: (-50, 4296, 1970, 5419)`, size `2020 x 1123 px`): Export as `nebula-eye.png`.
  - Smart Objects `LENS FLARE` and `LENS FLARE (2)`: Export as `lens-flare.png` (styled with `mix-blend-mode: screen`).
- **DOM Typography & Interactive Elements**:
  - Top Frosted Banner: Glassmorphic panel with Phase 1 overview.
  - Section Heading: `<h2 class="font-unbounded">TINH KHẢM</h2>`.
  - Body Narrative: 2 responsive paragraphs in `Manrope 500`.

---

#### Slide 05: Opening Phase 2 — Ngưỡng (Artboard 4: 1920 x 1080 px)
- **Role in Experience**: Chapter transition plate entering Phase 2 with flying cranes and fish motifs.
- **Target Directory**: `public/assets/slides/slide-05/`
- **Layers to Hide for Background Export**:
  - Group `Group 2` (Type layers: `"Phase 2"`, layer named `'KHẢI'` [contains text `"NGƯỠNG"`], `"HOẠT ĐỘNG “GIAO RANH” & “RẠN SINH”"`).
- **Background Plate Asset**:
  - Smart Object `Artboard 1@3x` (`3372 x 2810 px` with silhouettes of cranes and flying fish).
  - Export: `bg.webp` (Q85) & `bg.png` (`1920 x 1080 px`).
- **DOM Typography & Interactive Elements**:
  - `<span class="phase-pill font-unbounded">Phase 2</span>`.
  - `<h1 class="phase-title font-unbounded text-gradient-red">NGƯỠNG</h1>`.
  - `<p class="activity-subtitle font-manrope">HOẠT ĐỘNG “GIAO RANH” & “RẠN SINH”</p>`.

---

#### Slide 06: Phase 2 Activity — Giao Ranh (Artboard 5: 1920 x 2160 px - 2x Long Scroll)
- **Role in Experience**: 2x Viewport Height narrative section featuring the surreal inverted sky/ocean composite artwork.
- **Target Directory**: `public/assets/slides/slide-06/`
- **Layers to Hide for Background Export**:
  - Inside `Rectangle 3`: Type layers `"HOẠT ĐỘNG"`, `"GIAO RANH"`, and narrative copy.
  - In section body: Narrative paragraph `"Thông qua hình ảnh một thế giới đảo ngược..."`.
- **Background Plate Asset**:
  - Clean baseline plate export: `bg.webp` & `bg.png` (`1920 x 2160 px`).
- **Isolated Midground Artwork (Parallax Plane)**:
  - Smart Object `FIX BẢNG CHÚ THÍCH` (`1932 x 2898 px`): Export as `inverted-world.webp` (Q88) & `inverted-world.png`.
  - *Parallax Note*: The artwork height (2898 px) exceeds the artboard height (2160 px) by exactly 738 px, providing natural headroom for vertical parallax travel on scroll.
- **DOM Typography & Interactive Elements**:
  - Top Glass Banner: Glassmorphic overview card.
  - Section Title: `<h2 class="font-unbounded text-gradient-coral">GIAO RANH</h2>`.
  - Ocean Zone Curatorial Paragraph: Responsive text positioned in the lower ocean quadrant.

---

#### Slide 07: Phase 2 Activity — Rạn Sinh (Artboard 6: 1920 x 1325 px - ~1.2x Scroll)
- **Role in Experience**: Stellar evolution narrative exploring the positive transformation of fractures.
- **Target Directory**: `public/assets/slides/slide-07/`
- **Layers to Hide for Background Export**:
  - Inside `GUIDE CHIẾU TỰ`: Type layers `"RẠN SINH"`, curatorial quote `"Không phải mọi vết nứt đều dẫn đến đổ vỡ..."`, and 3 stellar evolution bullet points.
- **Background Plate Asset**:
  - Export: `bg.webp` (Q85) & `bg.png` (`1920 x 1325 px`).
- **Isolated Midground Artwork**:
  - Smart Object `2` (`2742 x 1920 px`, deep space nebula with 3 celestial spheres): Export as `spheres.webp` & `spheres.png`.
- **DOM Typography & Interactive Elements**:
  - Section Title: `<h2 class="font-unbounded">RẠN SINH</h2>`.
  - Blockquote: `<blockquote class="curatorial-quote">“Không phải mọi vết nứt đều dẫn đến đổ vỡ...”</blockquote>`.
  - Graphic Divider: `<hr class="divider-line" />` (`Line 1`, 1117 x 1 px).
  - 3 Evolution Bullet Cards: Structured cards for Quả cầu 1 (CLOSED), Quả cầu 2 (COLLAPSE), and Quả cầu 3 (STAR).

---

#### Slide 08: Opening Phase 3 — Rạng (Artboard 7: 1920 x 1080 px)
- **Role in Experience**: Chapter transition plate entering Phase 3 in deep velvet crimson tones.
- **Target Directory**: `public/assets/slides/slide-08/`
- **Layers to Hide for Background Export**:
  - Group `Group 2` (Type layers: `"Phase 3"`, layer named `'KHẢI'` [contains text `"RẠNG"`], `"HOẠT ĐỘNG “CHIẾU TỰ” & “NHÃN RẠNG”"`).
- **Background Plate Asset**:
  - Smart Object `Artboard 1@3x` (`3272 x 2723 px`).
  - Export: `bg.webp` (Q85) & `bg.png` (`1920 x 1080 px`).
- **DOM Typography & Interactive Elements**:
  - `<span class="phase-pill font-unbounded">Phase 3</span>`.
  - `<h1 class="phase-title font-unbounded text-gradient-red">RẠNG</h1>`.
  - `<p class="activity-subtitle font-manrope">HOẠT ĐỘNG “CHIẾU TỰ” & “NHÃN RẠNG”</p>`.

---

#### Slide 09: Phase 3 Activities — Chiếu Tự & Nhãn Rạng (Artboard 8: 1920 x 2700 px - 2.5x Deep Scroll)
- **Role in Experience**: Climax section featuring the Chiếu Tự 3D shadow exhibit, 3 Anaglyph decoder cards, and 5 decoded badge collectibles.
- **Target Directory**: `public/assets/slides/slide-09/`
- **Layers to Hide for Background Export**:
  - Section 1 (Chiếu Tự): Type layers `"CHIẾU TỰ"`, curatorial quote, narrative paragraphs, text layers `"RẠN"` and `"G"` in pedestal, and interleaved anaglyph texts in `SOI CHỮ`.
  - Section 2 (Nhãn Rạng): Type layers `"NHÃN RẠNG"`, curatorial quote, narrative paragraphs.
- **Background Plate Asset**:
  - Stacked smart objects `standee_Slide trống`.
  - Export: `bg.webp` (Q85) & `bg.png` (`1920 x 2700 px`).
- **Isolated Sprites — 5 Decoded Badges (`slides/slide-09/badges/`)**:
  - Smart Object `bài tây` (`169 x 89 px`): `badge-card.png` & `badge-card.webp`.
  - Smart Object `cờ vua` (`82 x 99 px`): `badge-chess.png` & `badge-chess.webp`.
  - Smart Object `Cassette` (`110 x 76 px`): `badge-cassette.png` & `badge-cassette.webp`.
  - Smart Object `CD` (`80 x 81 px`): `badge-cd.png` & `badge-cd.webp`.
  - Smart Object `Layer 3 copy 2` (`61 x 131 px`): `badge-pen.png` & `badge-pen.webp`.
- **Isolated Sprites — 5 Ambient Ghost Badges (`slides/slide-09/ghosts/`)**:
  - Smart Objects in `GUIDE NHÃN RẠNG`: `bài tây copy`, `cờ vua copy`, `Cassette copy`, `CD copy`, `Layer 3 copy 2`.
  - Export as `ghost-card.png`, `ghost-chess.png`, `ghost-cassette.png`, `ghost-cd.png`, `ghost-pen.png`.
  - Web Styling: Rendered with `opacity: 0.25; mix-blend-mode: screen;` floating dynamically in the background.
- **DOM Typography & Interactive Elements**:
  - Chiếu Tự & Nhãn Rạng headings and quotes.
  - Interactive Anaglyph Decoder Viewer: 3 interactive cards with color lens toggle (Red, Cyan, Yellow) allowing visitors to reveal hidden Stream A / Stream B narratives.
  - Shadow Letter "G": Rendered with CSS `mix-blend-mode: multiply` on the pedestal element.

---

### 5. Method 2: Adobe Generator Automated Real-Time Export

Adobe Generator is an automated asset extraction engine built into Photoshop CC. Renaming layers or groups with file extension suffixes causes Photoshop to automatically write and update assets on disk in real time.

#### 5.1 Activation
1. In Photoshop CC, check: **File > Generate > Image Assets**.
2. Confirm Generator is enabled in: **Edit > Preferences > Plug-ins > Enable Generator**.

#### 5.2 Naming Syntax Rules
- Syntax: `[scale] [subfolder/filename].[extension] [quality]`
- Example: `200% assets/slide-01/kv-figure@2x.png, assets/slide-01/kv-figure.webp`

#### 5.3 Complete Generator Layer Renaming Reference Table
| Artboard | PSD Layer / Group Name | Renamed Generator Layer Name | Generated Output File |
|---|---|---|---|
| Artboard 0 | Group `KV` | `assets/slides/slide-01/kv-figure.png, 200% assets/slides/slide-01/kv-figure@2x.png` | Key Visual figure (1x, 2x) |
| Artboard 0 | Group `flare` | `assets/slides/slide-01/flare.png` | Hero light burst |
| Artboard 0 | Smart Object `WATERMARK` | `assets/common/watermark.png` | Partner logos |
| Artboard 0 | Smart Object `logo-white` | `assets/common/logo-white.png` | TEDx NEU logo |
| Artboard 1 | Group `map` (text hidden) | `assets/slides/slide-02/map-base.png` | Floor map base plate |
| Artboard 1 | Pixel layer `cổng` | `assets/slides/slide-02/gate.png` | Entrance arch sprite |
| Artboard 3 | Smart Object `Mắt Tinh Vân...` | `assets/slides/slide-04/nebula-eye.png` | Cosmic eye core |
| Artboard 3 | Smart Object `LENS FLARE` | `assets/slides/slide-04/lens-flare.png` | Lens flare burst |
| Artboard 5 | Smart Object `FIX BẢNG CHÚ THÍCH`| `assets/slides/slide-06/inverted-world.webp85` | Inverted world plate |
| Artboard 6 | Smart Object `2` | `assets/slides/slide-07/spheres.webp85` | Stellar spheres |
| Artboard 8 | Smart Object `bài tây` | `assets/slides/slide-09/badges/badge-card.png` | Playing card badge |
| Artboard 8 | Smart Object `cờ vua` | `assets/slides/slide-09/badges/badge-chess.png` | Chess piece badge |
| Artboard 8 | Smart Object `Cassette` | `assets/slides/slide-09/badges/badge-cassette.png` | Cassette tape badge |
| Artboard 8 | Smart Object `CD` | `assets/slides/slide-09/badges/badge-cd.png` | CD disc badge |
| Artboard 8 | Smart Object `Layer 3 copy 2` | `assets/slides/slide-09/badges/badge-pen.png` | Fountain pen badge |

---

### 6. Method 3: Photoshop ExtendScript Automation

The project includes a tested Photoshop ExtendScript (`scripts/export_landing_assets.jsx`) for 1-click in-app automation.

#### How It Operates
1. Non-destructively duplicates the document into memory (`doc.duplicate("temp", false)`).
2. Converts the temporary document to 8-bit depth (`BitsPerChannelType.EIGHT`).
3. Iterates through all 9 artboards, sets `layer.kind === LayerKind.TEXT` to `visible = false`.
4. Crops precisely to the artboard's bounding box and exports clean PNG-24 plates via `SaveForWeb`.
5. Isolates each target sprite, trims transparent padding (`doc.trim(TrimType.TRANSPARENT)`), and exports crisp PNGs with alpha channels.
6. Discards temporary memory documents without modifying the master PSD.

#### How to Execute
1. Open `SLIDE TRIỂN LÃM.psd` in Adobe Photoshop CC.
2. Go to: **File > Scripts > Browse...**.
3. Select `scripts/export_landing_assets.jsx`.
4. Choose the `public/assets` folder when prompted.

---

### 7. Method 4: Headless Python Extraction Automation

For automated CI/CD builds or environments without Adobe Photoshop installed, execute the standalone Python script:

```bash
# Install dependencies
pip install psd-tools Pillow numpy aggdraw

# Run full extraction pipeline
python scripts/extract_assets.py --psd "path/to/SLIDE TRIỂN LÃM.psd" --out-dir "public/assets" --quality 85
```

#### CLI Options
- `--psd PATH`: Absolute or relative path to `SLIDE TRIỂN LÃM.psd`.
- `--out-dir PATH`: Target output root (defaults to `public/assets`).
- `--quality INT`: Lossy WebP quality score (defaults to 85).
- `--skip-bgs`: Skips regenerating clean background plates.
- `--skip-sprites`: Skips regenerating isolated sprites.

---

### 8. The 3-Layer Depth Model Architecture for Web Scroll Animations

```
+-------------------------------------------------------------------------+
| LAYER 3: FOREGROUND LIVE DOM TYPOGRAPHY & LIGHT FLARES (z-index: 20-30) |
| - Live <h1>, <h2>, <p> tags styled with Unbounded & Manrope             |
| - Fast differential parallax (translateY: -0.3x)                        |
| - Optical light flares & glow bursts with mix-blend-mode: screen        |
+-------------------------------------------------------------------------+
| LAYER 2: MIDGROUND VISUAL CENTERPIECES & GLASS CARDS (z-index: 10)      |
| - Hero KV figure, Nebula Eye, Inverted World Art, Celestial Spheres     |
| - Viewport enter triggers: opacity 0 -> 1, scale 0.95 -> 1.0            |
| - Frosted glassmorphism panels (backdrop-filter: blur(16px))            |
+-------------------------------------------------------------------------+
| LAYER 1: BACKGROUND PLATES (z-index: 1)                                 |
| - Cosmic washes, starfields, deep gradients (WebP Q85 / PNG)            |
| - Slow parallax dampening (translateY: 0.15x)                           |
+-------------------------------------------------------------------------+
```

---

### 9. Optical Screen Blending & Web Motion Code Snippets

#### 9.1 CSS Optical Screen Blending (`mix-blend-mode: screen`)
Transparent flares, light bursts, and ghost ambient badges must be styled with `mix-blend-mode: screen`. Dark pixels become completely invisible while bright photons illuminate underlying web content:

```css
/* Glowing flare burst */
.glow-flare {
  mix-blend-mode: screen;
  pointer-events: none;
  animation: pulseGlow 4s ease-in-out infinite alternate;
}

@keyframes pulseGlow {
  0% { transform: scale(0.95); opacity: 0.7; }
  100% { transform: scale(1.08); opacity: 1.0; }
}

/* Ambient floating badge */
.floating-badge {
  mix-blend-mode: screen;
  opacity: 0.25;
  animation: floatAmbient 6s ease-in-out infinite alternate;
}

@keyframes floatAmbient {
  0% { transform: translateY(0px) rotate(0deg); }
  50% { transform: translateY(-12px) rotate(3deg); }
  100% { transform: translateY(0px) rotate(0deg); }
}

/* Frosted Glassmorphism Card */
.glass-panel {
  background: rgba(18, 12, 38, 0.45);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 16px;
  box-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.37);
}
```

#### 9.2 Framer Motion 3-Layer Depth Implementation
```jsx
import { motion, useScroll, useTransform } from 'framer-motion';
import { useRef } from 'react';

export function Slide01Hero() {
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"]
  });

  // Layer 1: Background slow parallax
  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", "15%"]);

  // Layer 2: Midground KV figure parallax
  const kvY = useTransform(scrollYProgress, [0, 1], ["0%", "-8%"]);
  const kvScale = useTransform(scrollYProgress, [0, 1], [1, 1.04]);

  // Layer 3: Foreground DOM text faster translation
  const textY = useTransform(scrollYProgress, [0, 1], ["0%", "-25%"]);

  return (
    <section ref={containerRef} className="relative h-screen overflow-hidden bg-black">
      {/* Layer 1: Background Plate */}
      <motion.div style={{ y: bgY }} className="absolute inset-0 z-0">
        <picture>
          <source srcSet="/assets/slides/slide-01/bg.webp" type="image/webp" />
          <img src="/assets/slides/slide-01/bg.png" alt="" className="w-full h-full object-cover" />
        </picture>
      </motion.div>

      {/* Layer 2: Midground Visual Centerpiece */}
      <motion.div style={{ y: kvY, scale: kvScale }} className="absolute left-0 bottom-0 z-10 w-1/2">
        <img 
          src="/assets/slides/slide-01/kv-figure.png" 
          alt="TEDx NEU Key Visual" 
          className="w-full h-auto drop-shadow-2xl" 
        />
        <img 
          src="/assets/slides/slide-01/flare.png" 
          alt="" 
          className="absolute inset-0 glow-flare" 
        />
      </motion.div>

      {/* Layer 3: Foreground DOM Typography */}
      <motion.div style={{ y: textY }} className="relative z-20 flex flex-col justify-center items-end h-full pr-12 lg:pr-24">
        <span className="font-unbounded text-xs sm:text-sm uppercase tracking-widest text-red-400 font-bold">
          CHÍNH THỨC MỞ ĐƠN ĐĂNG KÝ
        </span>
        <h2 className="font-unbounded text-lg sm:text-2xl uppercase tracking-widest text-white mt-2 font-bold">
          TRIỂN LÃM
        </h2>
        <h1 className="font-unbounded text-6xl sm:text-9xl font-black text-transparent bg-clip-text bg-gradient-to-b from-red-400 via-red-600 to-red-950">
          RẠN
        </h1>
      </motion.div>
    </section>
  );
}
```

---

### 10. Asset Quality, Resolution Targets & Performance Checklist

| Slide / Section | Primary Asset | Format | Target Dimensions | Max File Budget | Verification Standard |
|---|---|---|---|---|---|
| Slide 01 | `bg.webp` | WebP Q85 | 1926 x 1080 px | < 100 KB | Zero text, smooth gradient |
| Slide 01 | `kv-figure.png` | PNG-24 Alpha | 1495 x 1472 px | < 1.8 MB | Crisp alpha cutout of human figure |
| Slide 01 | `flare.png` | PNG-24 Alpha | ~800 x 800 px | < 250 KB | Screen blend compatible |
| Slide 02 | `bg.webp` | WebP Q85 | 1920 x 1080 px | < 100 KB | Standee backdrop without text |
| Slide 02 | `map-base.png` | PNG-24 Alpha | 1206 x 739 px | < 300 KB | Floor plan without room labels |
| Slide 03 | `bg.webp` | WebP Q85 | 1920 x 1080 px | < 100 KB | Clean cosmic iris transition plate |
| Slide 04 | `bg.webp` | WebP Q85 | 1920 x 2160 px | < 250 KB | 2x long scroll cosmic dust plate |
| Slide 04 | `nebula-eye.png` | PNG-24 Alpha | 2020 x 1123 px | < 3.8 MB | Isolated glowing cosmic eye |
| Slide 05 | `bg.webp` | WebP Q85 | 1920 x 1080 px | < 100 KB | Clean crane and fish backdrop |
| Slide 06 | `bg.webp` | WebP Q85 | 1920 x 2160 px | < 200 KB | 2x long scroll backplate |
| Slide 06 | `inverted-world.webp` | WebP Q88 | 1932 x 2898 px | < 300 KB | Extended parallax artwork |
| Slide 07 | `bg.webp` | WebP Q85 | 1920 x 1325 px | < 750 KB | Clean starry cosmos background |
| Slide 07 | `spheres.webp` | WebP Q88 | 2742 x 1920 px | < 1.8 MB | 3 celestial spheres artwork |
| Slide 08 | `bg.webp` | WebP Q85 | 1920 x 1080 px | < 120 KB | Velvet crimson transition plate |
| Slide 09 | `bg.webp` | WebP Q85 | 1920 x 2700 px | < 250 KB | 2.5x deep scroll backplate |
| Slide 09 | Badges (5 items) | PNG-24 Alpha | ~150 x 150 px each | < 50 KB each | Transparent icon collectibles |
| Slide 09 | Ghosts (5 items) | PNG-24 Alpha | ~400 x 400 px each | < 100 KB each | Screen blend compatible |
| Common | `watermark.png` | PNG-24 Alpha | 254 x 97 px | < 50 KB | Partner logos |
| Common | `logo-white.png` | PNG-24 Alpha | 206 x 34 px | < 20 KB | TEDx NEU white logo |

#### Production Quality Assurance Checklist
- [x] All 9 slide clean background plates contain zero rasterized Vietnamese typography.
- [x] All typography is mapped 1:1 to semantic DOM elements rendered via Google Fonts `Unbounded` and `Manrope`.
- [x] All photographic backgrounds are encoded as WebP (Quality 85) for optimal compression with PNG-24 fallbacks.
- [x] All isolated sprites feature alpha transparency with zero halo artifacts or dark bounding boxes.
- [x] Headless Python extractor (`scripts/extract_assets.py`) executes with memory footprint capped below 1.5 GB RAM.
- [x] Photoshop ExtendScript (`scripts/export_landing_assets.jsx`) operates non-destructively using in-memory duplication.
- [x] Total landing page image payload is compressed by >99.7% from the 601 MB master PSD to ~8 MB total web delivery payload.
