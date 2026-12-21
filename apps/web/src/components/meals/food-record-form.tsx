import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { foodPhotoUrl } from '#/lib/food'
import type { FoodRecord, FoodRecordInput } from './food-record'
import type { PhotoChanges } from '../photos/photo-changes'
import { PhotoFields } from '../photos/photo-fields'
import { usePhotoChanges } from '../photos/use-photo-changes'

/** Today in this device's time zone, as a date input takes it. */
const today = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10)

/** The form for a new or saved meal or cooking record, photos included. */
export function FoodRecordForm({
  cooking,
  record,
  busy,
  onCancel,
  onSave,
}: {
  cooking: boolean
  record?: FoodRecord
  busy: boolean
  onCancel: () => void
  onSave: (input: FoodRecordInput, photos: PhotoChanges) => void
}) {
  const photos = usePhotoChanges(record?.photos ?? [])
  return (
    <form
      className="mt-6 rounded-2xl border p-5"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        onSave(
          {
            content: String(data.get('content')).trim(),
            amount: Number(data.get('amount')),
            recordedOn: String(data.get('recordedOn')),
            ...(cooking
              ? {
                  recipe: String(data.get('recipe')).trim(),
                  timesEaten: Number(data.get('timesEaten')),
                }
              : {}),
          },
          photos.changes(),
        )
      }}
    >
      <h2 className="mb-4 text-lg font-semibold">
        {record ? '記録を編集' : '記録を登録'}
      </h2>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className="mb-1.5 block text-sm font-medium">
            食べた内容・料理名
          </span>
          <textarea
            className={inputClassName}
            name="content"
            required
            maxLength={5000}
            defaultValue={record?.content}
          />
        </label>
        <label>
          <span className="mb-1.5 block text-sm font-medium">日付</span>
          <input
            className={inputClassName}
            name="recordedOn"
            type="date"
            required
            defaultValue={record?.recordedOn ?? today()}
          />
        </label>
        <label>
          <span className="mb-1.5 block text-sm font-medium">
            {cooking ? '材料費（円）' : '金額（円）'}
          </span>
          <input
            className={inputClassName}
            name="amount"
            type="number"
            required
            min={0}
            max={100000000}
            step={1}
            defaultValue={record?.amount}
          />
        </label>
        {cooking && (
          <>
            <label>
              <span className="mb-1.5 block text-sm font-medium">
                食べた回数
              </span>
              <input
                className={inputClassName}
                name="timesEaten"
                type="number"
                required
                min={0}
                max={100000}
                step={1}
                defaultValue={record?.timesEaten ?? 0}
              />
            </label>
            <label className="sm:col-span-2">
              <span className="mb-1.5 block text-sm font-medium">レシピ</span>
              <textarea
                className={`${inputClassName} min-h-32 py-2`}
                name="recipe"
                required
                maxLength={20000}
                defaultValue={record?.recipe}
              />
            </label>
          </>
        )}
      </fieldset>
      {cooking && (
        <p className="mt-3 text-sm text-muted-foreground">
          一食あたり＝材料費÷食べた回数。0回の場合は未計算です。表示は小数第2位までです。
        </p>
      )}
      <PhotoFields photos={photos} busy={busy} open={foodPhotoUrl} />
      <div className="mt-5 flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onCancel}
        >
          キャンセル
        </Button>
        <Button type="submit" disabled={busy || photos.preparing}>
          {busy ? '保存中…' : '保存'}
        </Button>
      </div>
    </form>
  )
}
