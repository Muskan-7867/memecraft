import { createFileRoute } from '@tanstack/react-router'
import { MemeEditor } from '#/components/editor/MemeEditor'
import { APP_NAME } from '#/lib/config'

const FONT_LINKS = [
  {
    rel: 'stylesheet',
    href: 'https://fonts.googleapis.com/css2?family=Anton&family=Archivo+Black&family=Bebas+Neue&family=Oswald:wght@500;700&display=swap',
  },
] as const

export const Route = createFileRoute('/create/')({
  head: () => ({
    meta: [
      { title: `Meme Editor — Create From Blank | ${APP_NAME}` },
      {
        name: 'description',
        content:
          'Open the free meme editor, upload your own image, add text and stickers, then download your meme as PNG or JPG.',
      },
      { name: 'robots', content: 'noindex' },
    ],
    links: [...FONT_LINKS],
  }),
  component: () => <MemeEditor template={null} />,
})
