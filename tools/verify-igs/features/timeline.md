# Timeline and playback

The bottom bar animates the data through time and lets a user seek and zoom the time
range the canvas shows.

## Sub-features

- `timeline-play` plays and pauses the animation.
- `timeline-seek` seeks by clicking the track.
- `timeline-zoom` zooms with the buttons and by dragging a region; `Fit to view` resets.
  Large zoom changes ease in; the clock total stays the recording length.
- `timeline-pan` scrolls the track to pan the zoomed view; a caption under the track reads
  `Showing a–b of total` and only appears while zoomed.
- `timeline-reset` returns to the start of the view.

## How to get to it (user POV)

- `Play`, `Reset`, `Zoom in`, `Zoom out`, `Fit to view` in the bottom bar; click or drag
  on the track to the right of the clock.

## Driving it with verify-igs

- **All of them.** `node $V/verify.mjs run timeline-playback`. The clock leaves `0:00` after
  Play and holds after Pause; a click at 75 percent of the track lands between 26 s and
  30 s of 37; `Fit to view` is disabled until zoomed, enabled after `Zoom in` and after a
  drag across 20 to 60 percent of the track; the view caption spans more seconds mid-zoom
  than settled, and scrolling over the track pans it while its span holds; `Reset` returns
  the clock to `0:00`.

## Gotchas

- Playback is slow in headless software rendering; the journey waits up to 60 s for the
  first second to elapse.
- The clock's text nodes are separated by newlines; compare through `clock(page)`.
- With the video shown, the YouTube player drives time and does not play headless.
- The track is `.igs-timeline-main .timeline-track` (`timelineTrack(page)`); the view
  caption is `.igs-timeline-viewinfo` and exists only while zoomed.
- Zoom animates for 280 ms; wait 500 ms before reading a settled view.
- Not covered: hover time, keyboard zoom, alt-drag pan.
