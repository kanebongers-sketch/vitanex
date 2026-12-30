import { describe, expect, it, vi } from 'vitest'
import { alleRijen } from './alle-rijen'

const bron = (n: number) => Array.from({ length: n }, (_, id) => ({ id }))
const vraagUit = (rijen: unknown[]) => vi.fn(async (van: number, tot: number) => ({ data: rijen.slice(van, tot + 1), error: null as unknown }))

describe('alleRijen', () => {
  it('haalt meer dan 1000 rijen op, elk precies een keer', async () => {
    const vraag = vraagUit(bron(2345))
    const uit = await alleRijen<{ id: number }>(vraag)
    expect(uit?.map((r) => r.id)).toEqual(bron(2345).map((r) => r.id))
    expect(vraag.mock.calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]])
  })
  it('vraagt bij precies 1000 rijen nog een keer', async () => {
    const vraag = vraagUit(bron(1000))
    expect(await alleRijen(vraag)).toHaveLength(1000)
    expect(vraag).toHaveBeenCalledTimes(2)
  })
  it('geeft een lege lijst als er niets is', async () => {
    expect(await alleRijen(vraagUit([]))).toEqual([])
  })
  it('geeft null bij een fout, ook halverwege', async () => {
    const vraag = vi.fn(async (van: number) => (van === 0 ? { data: bron(1000), error: null } : { data: null, error: new Error('weg') }))
    expect(await alleRijen(vraag)).toBeNull()
  })
})
