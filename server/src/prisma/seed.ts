import { PrismaClient, ListCategory, CommentPermission } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database with test users, lists, ratings, reviews, and engagement activity...');

  const passwordHash = await bcrypt.hash('Password123!', 10);

  // 1. Create Test Users
  const userSeeds = [
    { username: 'melody_master', email: 'melody@zema.test', displayName: 'Melody Master', bio: 'Curating ambient and electronic essentials.' },
    { username: 'sonic_explorer', email: 'sonic@zema.test', displayName: 'Sonic Explorer', bio: 'Digging deep into 70s jazz fusion and vinyl cuts.' },
    { username: 'rhythm_rebel', email: 'rhythm@zema.test', displayName: 'Rhythm Rebel', bio: 'Hip hop head, beatmaker, crate digger.' },
    { username: 'indie_head', email: 'indie@zema.test', displayName: 'Indie Head', bio: 'Post-punk, shoe-gaze, and bedroom pop.' },
    { username: 'classic_wave', email: 'classic@zema.test', displayName: 'Classic Wave', bio: 'Collector of golden era rock & soul.' },
    { username: 'synth_runner', email: 'synth@zema.test', displayName: 'Synth Runner', bio: 'Retrowave, cyberpunk, and modular synth enthusiast.' },
    { username: 'bass_line', email: 'bass@zema.test', displayName: 'Bass Line', bio: 'Dubstep, garage, drum & bass, and UK bass culture.' },
    { username: 'ethio_grooves', email: 'ethio@zema.test', displayName: 'Ethio Grooves', bio: 'Ethio-jazz, Tizita vibes, and modern Afrobeat soundscapes.' },
    { username: 'vocal_soul', email: 'vocal@zema.test', displayName: 'Vocal Soul', bio: 'R&B, Gospel, Neo-Soul vocals.' },
    { username: 'ambient_drift', email: 'ambient@zema.test', displayName: 'Ambient Drift', bio: 'Field recordings, drone, and minimalist piano.' },
  ];

  const createdUsers: any[] = [];
  for (const u of userSeeds) {
    const user = await prisma.user.upsert({
      where: { username: u.username },
      update: {},
      create: {
        username: u.username,
        email: u.email,
        displayName: u.displayName,
        bio: u.bio,
        password: passwordHash,
        commentPermission: CommentPermission.ANYONE,
      },
    });
    createdUsers.push(user);
  }

  console.log(`Created/Ensured ${createdUsers.length} test users.`);

  // 2. Fetch existing releases, artists, and tracks for linking
  const releases = await prisma.release.findMany({ take: 30 });
  const artists = await prisma.artist.findMany({ take: 20 });
  const tracks = await prisma.track.findMany({ take: 50 });

  if (releases.length === 0) {
    console.log('No releases found in DB to link list items. Skipping list creation.');
    return;
  }

  // 3. Create public & private lists
  const listTitles = [
    { title: 'Essential 10/10 Masterpieces', category: ListCategory.ALBUMS, isPublic: true },
    { title: 'Late Night Midnight Moods', category: ListCategory.MIXED, isPublic: true },
    { title: 'Golden Era Hip Hop Classics', category: ListCategory.ALBUMS, isPublic: true },
    { title: 'Deep Focus & Ambient Work Sessions', category: ListCategory.MIXED, isPublic: true },
    { title: 'Top Ethiopian & African Jazz Cuts', category: ListCategory.MIXED, isPublic: true },
    { title: 'Personal Private Stash 2026', category: ListCategory.MIXED, isPublic: false },
    { title: 'Best Guitar Riffs of All Time', category: ListCategory.SINGLES, isPublic: true },
    { title: 'Underrated Modern EPs', category: ListCategory.EPS, isPublic: true },
    { title: 'Roadtrip Highway Anthems', category: ListCategory.MIXED, isPublic: true },
    { title: 'Vinyl Records I Want To Buy', category: ListCategory.ALBUMS, isPublic: true },
  ];

  let listCount = 0;
  const createdLists: any[] = [];
  for (let i = 0; i < listTitles.length; i++) {
    const owner = createdUsers[i % createdUsers.length];
    const itemData = listTitles[i];

    const list = await prisma.list.create({
      data: {
        title: itemData.title,
        description: `Curated collection by @${owner.username}. ${itemData.isPublic ? 'Publicly shared' : 'Private list'}.`,
        category: itemData.category,
        isPublic: itemData.isPublic,
        userId: owner.id,
      },
    });
    createdLists.push(list);
    listCount++;

    // Add 3-6 release items to each list
    const releaseSample = releases.slice(i % 5, (i % 5) + 5);
    for (let pos = 0; pos < releaseSample.length; pos++) {
      await prisma.listItem.create({
        data: {
          listId: list.id,
          releaseId: releaseSample[pos].id,
          position: pos + 1,
          notes: `Track note #${pos + 1} for ${releaseSample[pos].title}`,
        },
      }).catch(() => {}); // catch unique constraint duplicates if any
    }
  }

  console.log(`Created ${listCount} lists with items.`);

  // 4. Create engagement: List Likes & Comments
  for (const list of createdLists) {
    if (!list.isPublic) continue;

    // Add likes from random users
    for (const u of createdUsers) {
      if (u.id === list.userId) continue;
      if (Math.random() > 0.4) {
        await prisma.listLike.create({
          data: {
            listId: list.id,
            userId: u.id,
          },
        }).catch(() => {});

        // Add comments
        if (Math.random() > 0.6) {
          await prisma.listComment.create({
            data: {
              listId: list.id,
              userId: u.id,
              content: `Great list curation @${createdUsers.find(cu => cu.id === list.userId)?.username || 'user'}! Really enjoyed these picks.`,
            },
          }).catch(() => {});
        }
      }
    }
  }

  // 5. Create ratings and reviews for releases
  for (const release of releases) {
    for (const u of createdUsers) {
      if (Math.random() > 0.5) {
        const ratingVal = Math.floor(Math.random() * 5 + 6) / 2; // 3.0 to 5.0 in 0.5 steps
        await prisma.rating.upsert({
          where: { userId_releaseId: { userId: u.id, releaseId: release.id } },
          update: { value: ratingVal },
          create: { userId: u.id, releaseId: release.id, value: ratingVal },
        }).catch(() => {});

        if (Math.random() > 0.7) {
          await prisma.review.create({
            data: {
              userId: u.id,
              releaseId: release.id,
              content: `Incredible production on ${release.title}! One of my favorite records in this style.`,
            },
          }).catch(() => {});
        }
      }
    }
  }

  console.log('Seeding finished successfully!');
}

main()
  .catch((error) => {
    console.error('Seed error:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
