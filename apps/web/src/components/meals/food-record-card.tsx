import { Button } from '#/components/ui/button'
import { yen } from './food-record'
import type { FoodRecord } from './food-record'
import { foodPhotoUrl } from '#/lib/food'
import { PhotoStrip } from '../photos/photo-strip'

/** One meal or cooking record in the list. */
export function FoodRecordCard({
  record,
  cooking,
  busy,
  onEdit,
}: {
  record: FoodRecord
  cooking: boolean
  busy: boolean
  onEdit: () => void
}) {
  return (
    <article className="min-w-0 rounded-2xl border p-5">
      {!!record.photos?.length && (
        <PhotoStrip
          photos={record.photos}
          label={record.content}
          open={foodPhotoUrl}
        />
      )}
      <p className="text-sm text-muted-foreground">{record.recordedOn}</p>
      <h3 className="mt-2 whitespace-pre-wrap break-words text-lg font-semibold">
        {record.content}
      </h3>
      <p className="mt-3">
        {cooking ? '材料費' : '金額'}：{yen(record.amount)}
      </p>
      {cooking && (
        <>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm">
            レシピ：{record.recipe}
          </p>
          <p className="mt-3">食べた回数：{record.timesEaten}回</p>
          <p>
            一食あたり：
            {record.costPerMeal == null
              ? '未計算（0回）'
              : yen(record.costPerMeal)}
          </p>
        </>
      )}
      <Button
        variant="outline"
        className="mt-4"
        disabled={busy}
        onClick={onEdit}
        aria-label={`${record.content}を編集`}
      >
        編集
      </Button>
    </article>
  )
}
