import { clock, currentSeconds, loadedExample, timelineTrack } from '../lib.mjs'

export default async function (ctx) {
  const { page } = ctx
  await loadedExample(ctx)
  ctx.check((await currentSeconds(page)) === 0, 'starts at 0:00')

  const controlPositions = async () => {
    const leftOf = async (loc) => Math.round((await loc.boundingBox()).x)
    return [
      await leftOf(page.getByRole('button', { name: 'Reset', exact: true })),
      await leftOf(page.getByRole('button', { name: 'Zoom in', exact: true })),
      await leftOf(page.getByRole('combobox', { name: 'Playback speed' })),
    ].join('/')
  }
  const restingPositions = await controlPositions()

  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await page.getByRole('button', { name: 'Pause', exact: true }).waitFor()
  await page.waitForFunction(
    () => /0:0[1-9]\s*\/|0:[1-3]\d\s*\//.test(document.body.innerText),
    null,
    { timeout: 60000 }
  )
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await page.getByRole('button', { name: 'Play', exact: true }).waitFor()
  const paused = await currentSeconds(page)
  await ctx.shot('played-then-paused')
  ctx.check(paused > 0, `playback advanced the clock to ${paused}s`)
  await page.waitForTimeout(1200)
  ctx.check((await currentSeconds(page)) === paused, 'clock holds while paused')

  const box = await timelineTrack(page).boundingBox()
  await page.mouse.click(box.x + box.width * 0.75, box.y + box.height / 2)
  await page.waitForTimeout(300)
  const sought = await currentSeconds(page)
  await ctx.shot('click-to-seek')
  ctx.check(sought >= 26 && sought <= 30, `click at 75% seeks near 28s (got ${sought}s)`)

  const fit = page.getByRole('button', { name: 'Fit to view' })
  const total = async () => (await clock(page)).split('/')[1].trim()
  const fullLength = await total()
  const toSeconds = (t) => {
    const [m, s] = t.split(':').map(Number)
    return m * 60 + s
  }
  const viewInfo = async () => {
    const text = await page.locator('.igs-timeline-viewinfo').innerText()
    const m = text.match(/Showing (\d+:\d\d)–(\d+:\d\d) of (\d+:\d\d)/)
    return m ? { start: toSeconds(m[1]), end: toSeconds(m[2]), total: toSeconds(m[3]) } : null
  }
  const viewDuration = async () => {
    const v = await viewInfo()
    return v ? v.end - v.start : 0
  }
  ctx.check(await fit.isDisabled(), 'Fit to view is disabled when not zoomed')
  ctx.check(
    (await page.locator('.igs-timeline-viewinfo').count()) === 0,
    'no view-window caption when not zoomed'
  )

  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.locator('.igs-timeline-viewinfo').waitFor()
  const midZoom = await viewDuration()
  await page.waitForTimeout(500)
  const settled = await viewDuration()
  await ctx.shot('zoomed-in')
  ctx.check(await fit.isEnabled(), 'Zoom in enables Fit to view')
  ctx.check(
    (await controlPositions()) === restingPositions,
    `zooming does not move the controls (${restingPositions} then ${await controlPositions()})`
  )
  ctx.check(
    midZoom > settled + 1,
    `zoom eases in: view spans ${midZoom}s mid-way, ${settled}s settled`
  )
  ctx.check(
    (await total()) === fullLength,
    `clock total stays the recording length while zoomed (${await total()})`
  )
  ctx.check(
    (await viewInfo())?.total === toSeconds(fullLength),
    'the caption reports the full recording length as the total'
  )
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  ctx.check(overflow <= 0, `page does not scroll sideways (overflow ${overflow}px)`)

  // Scroll over the track to pan the zoomed view: the window slides, its width holds.
  const beforePan = await viewInfo()
  const panPlayhead = await currentSeconds(page)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.wheel(0, 400)
  await page.waitForTimeout(300)
  const afterPan = await viewInfo()
  await ctx.shot('scroll-to-pan')
  ctx.check(
    Math.abs(afterPan.start - beforePan.start) >= 1 &&
      Math.abs(afterPan.end - afterPan.start - (beforePan.end - beforePan.start)) <= 1,
    `scrolling pans without changing zoom (${beforePan.start}-${beforePan.end}s to ${afterPan.start}-${afterPan.end}s)`
  )
  ctx.check(
    (await currentSeconds(page)) === panPlayhead,
    'scrolling to pan does not move the playhead'
  )

  await fit.click()
  await page.waitForTimeout(500)
  ctx.check(await fit.isDisabled(), 'Fit to view resets the zoom')

  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(500)
  await ctx.shot('drag-to-zoom')
  ctx.check(await fit.isEnabled(), 'dragging a region zooms the timeline')

  await fit.click()
  await page.waitForTimeout(500)
  const top = box.y + box.height * 0.2
  await page.mouse.click(box.x + box.width * 0.5, top)
  await page.waitForTimeout(300)
  const clicked = await currentSeconds(page)
  await page.mouse.move(box.x + box.width * 0.5, top)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.8, top, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(500)
  ctx.check(
    (await fit.isEnabled()) && (await currentSeconds(page)) === clicked,
    `a drag that starts on the playhead line zooms and leaves the playhead at ${clicked}s`
  )
  await fit.click()
  await page.waitForTimeout(500)
  const knob = await page.locator('.igs-timeline-main .timeline-track__playhead-knob').boundingBox()
  await page.mouse.move(knob.x + knob.width / 2, knob.y + knob.height / 2)
  await page.mouse.down()
  await page.mouse.move(knob.x + knob.width / 2 + 120, knob.y + knob.height / 2, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(300)
  ctx.check(
    (await fit.isDisabled()) && (await currentSeconds(page)) > clicked,
    `a drag that starts on the playhead knob scrubs (${clicked}s to ${await currentSeconds(page)}s) without zooming`
  )
  const outlined = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.timeline-track, .timeline-track__handle')]
        .filter((el) => getComputedStyle(el).outlineStyle !== 'none')
        .map((el) => el.className.split(' ')[0])
    )
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2, { steps: 6 })
  await page.mouse.up()
  await page.keyboard.press('m')
  await page.keyboard.press('m')
  await page.mouse.move(700, 300)
  ctx.check(
    (await outlined()).length === 0,
    `no focus outline sticks after a mouse drag and a shortcut key (${(await outlined()).join(', ') || 'none'})`
  )
  await fit.click()
  await page.waitForTimeout(500)

  const speed = page.getByRole('combobox', { name: 'Playback speed' })
  for (const value of ['2', '10', '0.5', '1']) {
    await speed.selectOption(value)
    ctx.check((await speed.inputValue()) === value, `selecting ${value}× sets the speed`)
    const now = await controlPositions()
    if (now !== restingPositions) {
      ctx.check(
        false,
        `changing speed to ${value}× moved the controls (${restingPositions} then ${now})`
      )
    }
  }
  ctx.check(true, 'changing playback speed does not move the controls')

  await page.setViewportSize({ width: 640, height: 900 })
  await page.waitForTimeout(300)
  const bar = await page.locator('#timeline-controls').boundingBox()
  const play = await page.getByRole('button', { name: 'Play', exact: true }).boundingBox()
  const scrollable = await page
    .locator('#timeline-controls')
    .evaluate((el) => el.scrollLeft === 0 && el.scrollWidth >= el.clientWidth)
  await ctx.shot('narrow-window')
  ctx.check(
    play.x >= bar.x && scrollable,
    `Play stays reachable in a 640px window (button at ${Math.round(play.x)}px, bar from ${Math.round(bar.x)}px)`
  )
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.waitForTimeout(300)

  await page.getByRole('button', { name: 'Reset', exact: true }).click()
  await page.waitForTimeout(300)
  await ctx.shot('reset')
  ctx.check((await currentSeconds(page)) === 0, 'Reset returns to 0:00')
  ctx.noPageErrors()
}
