# Anilyze — Feature Roadmap & TODO

Planned post-v1.0.0 animation study upgrades.

---

## 1. Live Spacing & Velocity Graph (for Motion Curve Tracker)
- [ ] Calculate frame-to-frame distance (spacing / speed) from existing Motion Curve Tracker points.
- [ ] Display a compact **Spacing / Velocity Graph** docked in Study Mode showing ease-in, ease-out, hang-time, and sudden snaps (Graph Editor style).
- [ ] Support toggling multiple tracks in the graph with matching track colors.
- [ ] Highlight the active playhead frame on the graph and allow clicking any point on the graph to jump to that frame.

---

## 2. Video → 3D Pose Model & Bone-Curve Analyzer ("3D Pose Lab")
- [ ] Run local, 100% offline 3D pose estimation (MediaPipe Pose Landmarker — 33 3D world landmarks) across the active Study Mode clip (respecting trim bounds).
- [ ] Render an interactive, orbitable **Three.js 3D Studio Mannequin / Joint Rig** synced frame-for-frame with Study Mode's timeline.
- [ ] Add a **Smoothing** slider to clean up single-camera jitter.
- [ ] Allow selecting any bone (Hips/COG, Head, Left/Right Wrist, Elbows, Feet) to display:
  - 3D motion arc trail in the 3D viewport
  - Live X / Y / Z translation & speed curves
- [ ] Optional: One-click **Export `.bvh`** so animators can import the extracted blocking motion into 3D software.

---

## 3. Point-and-Track Region Isolation (Stabilized Detail Focus)
- [ ] Let the user click/box any target region on the video (e.g., a character's **lips**, **eyes**, **hand**, or **foot**).
- [ ] Automatically track that point across frames (local face-landmark lock for lips/eyes + optical flow / patch matching for any body part or prop).
- [ ] Provide a **Stabilized Isolation View** (cropped & centered tightly on the tracked target) so the camera stays locked onto the moving lips/hand — removing head/body motion so you can study pure lip-sync shapes, eye darts, or hand overlap in isolation.

---

## 4. Contrapposto & Balance Plumb-Line Guides
- [ ] Add quick toggleable study guides directly over the Study Mode viewport:
  - Draggable vertical **Balance / Gravity Plumb Line** to check center-of-gravity alignment over planted feet.
  - Draggable **Shoulder vs. Hip Tilt Lines** (contrapposto angles) to study weight shifts and dynamic pose balance.
- [ ] Persist guide positions per clip or allow quick 1-click reset.

---

## 5. Multi-Frame Pose Strip (Thumbnail Filmstrip)
- [ ] Allow pinning 3–6 key frames from the current clip into a compact side-by-side Pose Strip in Study Mode.
- [ ] Show frame number & marker label under each pinned thumbnail so animators can compare anticipation, apex, and landing silhouettes at a glance without scrubbing back and forth.
- [ ] Clicking any pinned pose jumps the playhead straight to that frame.

---

## 6. In-App Supporter Tier Badge (Optional Supporter Link)
- [ ] Connect Paystack subscriptions via a lightweight backend (e.g., Supabase + Paystack webhook) so supporters can optionally link their email or supporter code inside Anilyze.
- [ ] Display the supporter's metallic isometric cube badge (**Supporter**, **Bronze**, **Silver**, **Gold**, **Platinum**, **Titanium**, or **Diamond**) right inside the Anilyze desktop UI (e.g., in the top bar and Settings → About).
- [ ] Cache the badge locally so Anilyze remains 100% offline-friendly and purely cosmetic (no paywalled features).
