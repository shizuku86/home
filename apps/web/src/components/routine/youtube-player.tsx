import { useState } from 'react'
import { Play } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { embedUrl, watchUrl } from '#/lib/routine/youtube'

import { textOf } from '#/lib/text/text'
import routineText from '#/text/routine.gen'

const say = textOf(routineText)
/**
 * A YouTube video played in the page. Nothing is asked of YouTube until
 * the button is pressed; the player then takes the button's place.
 */
export function YoutubePlayer({
  videoId,
  title,
}: {
  videoId: string
  title: string
}) {
  const [playing, setPlaying] = useState(false)
  return (
    <div className="grid gap-2">
      <div className="aspect-video w-full overflow-hidden rounded-xl border bg-muted">
        {playing ? (
          <iframe
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="size-full"
            referrerPolicy="strict-origin-when-cross-origin"
            src={embedUrl(videoId)}
            title={title}
          />
        ) : (
          <div className="grid size-full place-items-center">
            <Button onClick={() => setPlaying(true)}>
              <Play aria-hidden="true" />
              {say('youtube-player.button', { title })}
            </Button>
          </div>
        )}
      </div>
      <a
        className="justify-self-start text-xs text-muted-foreground underline underline-offset-4"
        href={watchUrl(videoId)}
        rel="noreferrer"
        target="_blank"
      >
        {say('youtube-player.a')}
      </a>
    </div>
  )
}
