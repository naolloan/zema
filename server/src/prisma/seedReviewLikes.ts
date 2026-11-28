import { PrismaClient, CommentPermission } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding 30 likes on a review to test 25-item pagination...');

  const passwordHash = await bcrypt.hash('Password123!', 10);

  // 1. Find target review
  const review = await prisma.review.findFirst({
    include: {
      user: true,
      release: true,
    },
  });

  if (!review) {
    throw new Error('No existing review found. Please run npm run db:seed first.');
  }

  console.log(`Target review ID: ${review.id}`);
  console.log(`Reviewer: @${review.user.username}`);
  console.log(`Release ID: ${review.release.id} (${review.release.title})`);

  // 2. Create 30 liker users & add review likes
  let addedCount = 0;
  for (let i = 1; i <= 30; i++) {
    const username = `liker_user_${i}`;
    const email = `liker${i}@zema.test`;
    const displayName = `Liker User ${i}`;

    const likerUser = await prisma.user.upsert({
      where: { username },
      update: {},
      create: {
        username,
        email,
        displayName,
        password: passwordHash,
        commentPermission: CommentPermission.ANYONE,
      },
    });

    // Add review like if not already liked
    const existingLike = await prisma.reviewLike.findUnique({
      where: {
        userId_reviewId: {
          userId: likerUser.id,
          reviewId: review.id,
        },
      },
    });

    if (!existingLike) {
      await prisma.reviewLike.create({
        data: {
          userId: likerUser.id,
          reviewId: review.id,
        },
      });
      addedCount++;
    }
  }

  const totalLikes = await prisma.reviewLike.count({ where: { reviewId: review.id } });
  console.log(`Added ${addedCount} new likes. Total likes on review: ${totalLikes}`);
  console.log(`Direct URL: http://localhost:3002/reviews/${review.id}/likes`);
  console.log(`Letterboxd URL: http://localhost:3002/${review.user.username}/release/${review.release.id}/likes`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
