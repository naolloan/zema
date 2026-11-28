import { BrandMark, BrandWordmark, type BrandVariant } from '@/components/brand/brand-logo'

const variants: Array<{
  id: BrandVariant
  title: string
  description: string
}> = [
  {
    id: 'primary',
    title: 'Primary mark',
    description: 'Three listening circles joined by a single musical phrase.',
  },
  {
    id: 'monochrome',
    title: 'Monochrome',
    description: 'A neutral version for restrained editorial and partner placements.',
  },
  {
    id: 'small',
    title: 'Small scale',
    description: 'The simplified mark used for favicons, loaders, and compact navigation.',
  },
]

export default function BrandPage() {
  return (
    <main className="min-h-screen bg-[#0b0f16] px-6 py-12 text-white sm:px-10 lg:px-16">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-3xl">
          <p className="z-kicker text-[#8ecae6]">The mark</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-[0.08em] text-white sm:text-5xl">
            The visual language of <BrandWordmark className="font-bold text-white" />
          </h1>
          <p className="mt-4 text-base leading-7 text-white/70 sm:text-lg">
            A three-disc rhythm with one continuous note: familiar at a glance, distinctly musical up close.
          </p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {variants.map((variant) => (
            <section
              key={variant.id}
              className="z-card p-6"
            >
              <div className="z-panel px-5 py-7">
                <BrandMark variant={variant.id} className="mx-auto h-28 w-auto" withGlow />
                <div className="mt-5 flex items-center justify-center gap-3">
                  <BrandWordmark className="text-3xl text-white" />
                </div>
              </div>
              <h2 className="mt-6 text-xl font-semibold text-white">{variant.title}</h2>
              <p className="mt-3 text-sm leading-6 text-white/72">{variant.description}</p>
            </section>
          ))}
        </div>
      </div>
    </main>
  )
}
