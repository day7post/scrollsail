// join.a is the first discarded row in the earlier frame, join.b the first
// retained row in the next frame. The height is the sum of the retained spans.
export function layout(frames, joins) {
  if (!frames.length || joins.length !== frames.length - 1) throw Error('length')
  const width = frames[0].width
  let height = 0
  const parts = frames.map((frame, i) => {
    const from = i ? joins[i-1].b : 0
    const end = i < joins.length ? joins[i].a : frame.height
    if (!Number.isInteger(from) || !Number.isInteger(end) || from < 0 || from >= end ||
        end > frame.height || frame.width !== width) throw Error('range')
    const part = { frame, from, end, y: height }
    height += end - from
    return part
  })
  return { parts, width, height }
}

export function pixels(plan) {
  const { width, height, parts } = plan
  const data = new Uint8ClampedArray(width * height * 4)
  for (const { frame, from, end, y } of parts) {
    data.set(frame.data.subarray(4 * width * from, 4 * width * end), 4 * width * y)
  }
  return { width, height, data }
}
