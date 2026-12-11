import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blocksOf, diff, documentChanges, plainText } from '../src/lib/diff.ts'

test('a list diff keeps what is common and puts removals before additions', () => {
  assert.deepEqual(diff([1, 2, 3, 4], [1, 5, 3, 4, 6]), [
    { kind: 'same', items: [1] },
    { kind: 'removed', items: [2] },
    { kind: 'added', items: [5] },
    { kind: 'same', items: [3, 4] },
    { kind: 'added', items: [6] },
  ])
  assert.deepEqual(diff([], []), [])
  assert.deepEqual(diff(['a'], ['a']), [{ kind: 'same', items: ['a'] }])
  // Putting either side back together gives the list it came from.
  const random = (n: number) => Array.from({ length: n }, (_, i) => (i * 7919 + n * 31) % 5)
  for (const [a, b] of [
    [random(20), random(33)],
    [random(1), random(12)],
    [random(40), []],
  ] as const) {
    const parts = diff([...a], [...b])
    const side = (skip: string) => parts.filter((part) => part.kind !== skip).flatMap((part) => part.items)
    assert.deepEqual(side('added'), a)
    assert.deepEqual(side('removed'), b)
  }
})

test('Markdown is cut at blank lines but not inside code, and reads plain without its marks', () => {
  assert.deepEqual(blocksOf('# A\n\nB\nC\n\n```\nx\n\ny\n```\n'), ['# A', 'B\nC', '```\nx\n\ny\n```'])
  assert.equal(plainText('## **Đậm** và [liên kết](x)'), 'Đậm và liên kết')
  assert.equal(plainText('| A | B |\n|---|---|\n| 1 | 2 |'), 'A | B\n1 | 2')
})

test('a reworded block is shown word by word, an unrelated one as taken out and put in', () => {
  const [change] = documentChanges('Nút màu xanh ở góc phải', 'Nút màu đỏ ở góc phải')
  assert.equal(change!.kind, 'changed')
  assert.deepEqual(
    documentChanges('Hoàn toàn khác biệt', 'Một nội dung mới tinh').map((item) => item.kind),
    ['removed', 'added'],
  )
})
