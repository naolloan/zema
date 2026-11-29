import Link from 'next/link'
import { PosterCard } from '@/components/music/poster-card'
import { HomePopularLists } from '@/components/home/home-popular-lists'
import { HomeReviewCard } from '@/components/home/home-review-card'
import { HomeAuthSwitch } from '@/components/home/home-auth-switch'
import { HomeHeroActions } from '@/components/home/home-auth-cta'
import { FeatureTile } from '@/components/home/feature-tile'
import { getHomepageData, getPopularLists, getPopularMembers, getPopularReleases, getRecentReviews, getReleases } from '@/lib/music-api'
import { UserAvatar } from '@/components/profile/user-avatar'
import { releaseHref, userHref, userSectionHref } from '@/lib/routes'
import type { Release, User } from '@/types'

function FeatureEyeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 44" aria-hidden="true" className={className}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M32 6C17.1 6 6.1 13.5 0 22c6.1 8.5 17.1 16 32 16s25.9-7.5 32-16C57.9 13.5 46.9 6 32 6Zm0 27a11 11 0 1 0 0-22 11 11 0 0 0 0 22Z"
      />
      <circle cx="32" cy="22" r="5.5" fill="currentColor" />
    </svg>
  )
}

function FeatureHeartIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 58 52" aria-hidden="true" className={className}>
      <path
        fill="currentColor"
        d="M29 47 6.2 25.8C-5 14.5 7.4-4 29 13.5 50.6-4 63 14.5 51.8 25.8Z"
      />
    </svg>
  )
}

function FeatureLinesIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 58 56" aria-hidden="true" className={className}>
      <rect x="5" y="6" width="48" height="6" fill="currentColor" />
      <rect x="5" y="17" width="48" height="6" fill="currentColor" />
      <rect x="5" y="28" width="48" height="6" fill="currentColor" />
      <rect x="5" y="39" width="48" height="6" fill="currentColor" />
      <rect x="5" y="50" width="34" height="6" fill="currentColor" />
    </svg>
  )
}

function FeatureStarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 58 56" aria-hidden="true" className={className}>
      <path
        fill="currentColor"
        d="M29 1.5 35.1 20.3h19.7L38.9 31.7 45 50.5 29 38.9 13 50.5l6.1-18.8L3.2 20.3h19.7Z"
      />
    </svg>
  )
}

function FeatureCalendarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 58 60" aria-hidden="true" className={className}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M12 5h6v10h22V5h6v10h7v40H5V15h7V5Zm-1 18v26h36V23H11Z"
      />
      <rect x="17" y="31" width="7" height="7" fill="currentColor" />
      <rect x="28" y="31" width="7" height="7" fill="currentColor" />
      <rect x="17" y="42" width="7" height="7" fill="currentColor" />
      <rect x="28" y="42" width="7" height="7" fill="currentColor" />
    </svg>
  )
}

function FeatureGridIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 58 52" aria-hidden="true" className={className}>
      <rect x="4" y="3" width="24" height="22" fill="currentColor" />
      <rect x="30" y="3" width="24" height="22" fill="currentColor" />
      <rect x="4" y="27" width="24" height="22" fill="currentColor" />
      <rect x="30" y="27" width="24" height="22" fill="currentColor" />
    </svg>
  )
}

const featureTiles = [
  {
    href: '/diary',
    icon: FeatureEyeIcon,
    hoverBg: '#00c030',
    text: 'Keep track of every release you’ve listened to, or start fresh from the day you join.',
  },
  {
    href: '/releases',
    icon: FeatureHeartIcon,
    hoverBg: '#ee7000',
    text: 'Show some love for your favorite records, lists and reviews with a like.',
  },
  {
    href: '/reviews',
    icon: FeatureLinesIcon,
    hoverBg: '#209ce4',
    text: 'Write and share reviews, and follow friends and other members to read theirs.',
  },
  {
    href: '/reviews',
    icon: FeatureStarIcon,
    hoverBg: '#00c030',
    text: 'Rate each release on a five-star scale, including halves, to record your reaction.',
  },
  {
    href: '/diary',
    icon: FeatureCalendarIcon,
    hoverBg: '#ee7000',
    text: 'Keep a listening diary and build a timeline of the music moving through your life.',
  },
  {
    href: '/lists',
    icon: FeatureGridIcon,
    hoverBg: '#209ce4',
    text: 'Make and share lists on any topic, from personal canon to records you still need to hear.',
  },
]

function formatCompact(value?: number) {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: value && value >= 1000 ? 1 : 0,
  }).format(value || 0)
}

function BackgroundArtwork({ releases }: { releases: Release[] }) {
  const artworkReleases = releases.filter((release) => release.artworkUrl).slice(0, 8)

  if (!artworkReleases.length) return null

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[590px] overflow-hidden bg-[#14181c]">
      <div className="absolute left-1/2 top-0 h-full w-full max-w-[1140px] -translate-x-1/2 overflow-hidden">
        <img
          src={artworkReleases[0].artworkUrl || ''}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full scale-[1.04] object-cover opacity-[0.72] blur-[0.5px]"
        />
      </div>
      <div className="lb-backdrop-mask opacity-[0.94]" />
      <div className="absolute inset-x-0 bottom-0 h-[310px] bg-gradient-to-b from-transparent via-[#14181c]/[0.76] to-[#14181c]" />
      <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#14181c]/60 to-transparent" />
    </div>
  )
}

function BackdropCredit({ release }: { release?: Release }) {
  if (!release) return null

  const year = release.releaseDate ? new Date(release.releaseDate).getFullYear() : null

  return (
    <div className="pointer-events-none absolute inset-x-0 top-[330px] z-20 hidden lg:block">
      <div className="mx-auto flex max-w-[1120px] justify-end px-4">
        <Link
          href={releaseHref(release)}
          className="pointer-events-auto rotate-180 text-[10px] font-bold uppercase tracking-[0.22em] text-white/38 drop-shadow-[0_2px_5px_rgba(0,0,0,0.85)] transition [writing-mode:vertical-rl] hover:text-white"
          aria-label={`View ${release.title}`}
        >
          {release.title}{year ? ` (${year})` : ''}
        </Link>
      </div>
    </div>
  )
}

function uniqueReleases(items: Array<Release | undefined | null>) {
  const seen = new Set<string>()
  const releases: Release[] = []

  for (const release of items) {
    if (!release || seen.has(release.id)) continue
    seen.add(release.id)
    releases.push(release)
  }

  return releases
}

function MemberRow({ member }: { member: User }) {
  const reviewCount = member.counts?.reviews ?? 0
  const logCount = member.counts?.diaryEntries ?? member.counts?.likedReleases ?? 0

  return (
    <div className="flex items-center gap-3 py-2.5">
      <Link href={userHref(member)} className="shrink-0">
        <UserAvatar user={member} className="h-8 w-8" textClassName="text-[9px]" />
      </Link>
      <div className="min-w-0">
        <Link
          href={userHref(member)}
          className="block truncate font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[14px] font-bold text-white transition-colors duration-150 hover:text-[#40bcf4]"
        >
          {member.displayName || member.username}
        </Link>
        <p className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[12px] text-[#667788]">
          <Link
            href={userSectionHref(member, 'diary')}
            className="text-[#667788] hover:text-[#99aabb] transition-colors duration-150"
          >
            {logCount.toLocaleString()} {logCount === 1 ? 'log' : 'logs'}
          </Link>
          <span>, </span>
          <Link
            href={userSectionHref(member, 'reviews')}
            className="text-[#667788] hover:text-[#99aabb] transition-colors duration-150"
          >
            {reviewCount.toLocaleString()} {reviewCount === 1 ? 'review' : 'reviews'}
          </Link>
        </p>
      </div>
    </div>
  )
}

export default async function Home() {
  const [homepageData, popularListsData, popularMembersRes, fallbackPopular, fallbackReviews, catalogFallback] = await Promise.all([
    getHomepageData(),
    getPopularLists(6),
    getPopularMembers(5),
    getPopularReleases(undefined, 12),
    getRecentReviews(12, 0),
    getReleases({ sort: 'popular', limit: 12 }),
  ])
  const popularMembers = popularMembersRes.data

  const trendingReleases = uniqueReleases([
    ...(homepageData?.trending?.items || []).map((item) => item.release),
    ...(fallbackPopular?.items || []).map((item) => item.release),
    ...(homepageData?.albums?.items || []).map((item) => item.release),
    ...(homepageData?.songs?.items || []).map((item) => item.release),
    ...(catalogFallback?.data || []),
    ...((homepageData?.recentReviews || fallbackReviews?.data || []).map((review) => review.release)),
  ])
  const recentReviews = homepageData?.recentReviews?.length ? homepageData.recentReviews : fallbackReviews?.data ?? []
  const loggedCount = homepageData?.stats?.diaryEntries
  const heroRelease = trendingReleases.find((release) => release.artworkUrl) || trendingReleases[0]

  return (
    <HomeAuthSwitch>
      <main className="min-h-screen bg-[#14181c] text-[#9ab]">
        <section className="relative overflow-hidden bg-[#14181c] pb-10">
          <BackgroundArtwork releases={trendingReleases} />
          <BackdropCredit release={heroRelease} />

          <div className="relative z-10 mx-auto max-w-[950px] px-4 sm:px-6">
            <div className="mx-auto max-w-[720px] pb-10 pt-[366px] text-center sm:pt-[435px]">
              <h1 className="z-home-hero-headline text-[35px] leading-[1.14] tracking-[-0.02em] text-white drop-shadow-[0_3px_18px_rgba(0,0,0,0.9)] sm:text-[41px]">
                Track music you’ve listened to.<br />
                Save records you want to hear.<br />
                Tell your friends what’s good.
              </h1>

              <div className="mt-11 flex flex-col items-center justify-center gap-11">
                <HomeHeroActions centered />
                <p className="text-[13px] uppercase tracking-[0.075em] text-[#678]">
                  The social app for your life in music.
                </p>
              </div>
            </div>

            {trendingReleases.length ? (
              <section className="relative z-20 mt-9">
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6 sm:gap-3.5">
                  {trendingReleases.slice(0, 6).map((release) => (
                    <PosterCard key={release.id} release={release} showDetails={false} aspectRatio="poster" variant="letterboxd" />
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        </section>

        <div className="mx-auto max-w-[950px] space-y-12 px-4 py-10 sm:px-6">
          <section>
            <h2 className="z-kicker mb-4">Zeማa lets you…</h2>
            <div className="grid gap-[10px] sm:grid-cols-2 lg:grid-cols-3">
              {featureTiles.map((tile) => {
                const Icon = tile.icon
                return (
                  <FeatureTile
                    key={tile.text}
                    href={tile.href}
                    hoverBg={tile.hoverBg}
                    text={tile.text}
                  >
                    <Icon className="mt-1 h-12 w-12 shrink-0 text-[#a8b8c6] transition-colors duration-200 group-hover:text-white" />
                  </FeatureTile>
                )
              })}
            </div>
          </section>

          {recentReviews.length ? (
            <section>
              <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-2">
                <h2 className="z-kicker">Just reviewed…</h2>
                {typeof loggedCount === 'number' ? (
                  <p className="z-kicker">{formatCompact(loggedCount)} records logged</p>
                ) : null}
              </div>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-12">
                {recentReviews.slice(0, 12).map((review) => (
                  <PosterCard key={review.id} release={review.release} showDetails={false} aspectRatio="poster" variant="reviewed" />
                ))}
              </div>
            </section>
          ) : null}

          <section className="py-6 text-center">
            <h2 className="font-['GraphikWeb',_-apple-system,_BlinkMacSystemFont,_'Segoe_UI',_sans-serif] text-[26px] font-light leading-8 text-[#aabbcc]">
              Write and share reviews. Compile your own lists. Share your life in music.
            </h2>
            <p className="mx-auto mt-2 max-w-[650px] text-[15px] text-[#8899aa]">
              Below are some popular reviews and lists from this week.{' '}
              <Link href="/auth/register" className="text-[#ddeeff] transition-colors duration-150 hover:text-[#40bcf4]">
                Sign up
              </Link>{' '}
              to create your own.
            </p>
          </section>

          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1fr_320px]">
            <section>
              <div className="mb-1 flex items-center justify-between border-b border-white/10 pb-2">
                <h2 className="z-kicker">
                  <Link href="/reviews/popular/this/week" className="hover:text-white transition-colors">
                    Popular reviews this week
                  </Link>
                </h2>
                <Link href="/reviews/popular/this/week" className="text-[11px] font-normal uppercase tracking-[0.08em] text-[#678] transition-colors duration-150 hover:text-[#40bcf4]">More</Link>
              </div>
              <div>
                {recentReviews.slice(0, 6).map((review) => (
                  <HomeReviewCard key={review.id} review={review} />
                ))}
              </div>
            </section>

            <aside className="space-y-8">
              {popularListsData.length ? (
                <section>
                  <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-2">
                    <h2 className="z-kicker">Popular lists</h2>
                    <Link href="/lists" className="z-kicker transition hover:text-white">More</Link>
                  </div>
                  <HomePopularLists lists={popularListsData.slice(0, 3)} columns={1} />
                </section>
              ) : null}

              {popularMembers.length ? (
                <section>
                  <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-2">
                    <h2 className="z-kicker">Popular members</h2>
                    <Link href="/members" className="z-kicker transition hover:text-white">More</Link>
                  </div>
                  <div className="divide-y divide-white/8">
                    {popularMembers.map((member) => <MemberRow key={member.id} member={member} />)}
                  </div>
                </section>
              ) : null}
            </aside>
          </div>
        </div>
      </main>
    </HomeAuthSwitch>
  )
}
