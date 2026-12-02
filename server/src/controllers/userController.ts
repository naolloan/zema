import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { createError } from '../middleware/errorHandler';
import { prisma } from '../prisma';
import { AuthRequest } from '../middleware/auth';
import { getPublicApiUrl } from '../utils/auth';
import { releaseSummaryInclude, reviewInclude, serializeArtistSummary, serializeReleaseSummary, serializeReview, serializeUserSummary } from '../utils/serializers';
import { isReservedUsername, resolveUserIdOrFallback } from '../utils/slugs';

const AVATAR_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'avatars');
const USERNAME_REGEX = /^[a-zA-Z0-9._-]+$/;
const USERNAME_MIN_LENGTH = 3;
const USERNAME_MAX_LENGTH = 20;

function normalizeSearchText(value: string | null | undefined) {
  return (value || '').trim().toLowerCase();
}

function scoreQueryMatch(query: string, candidate: string | null | undefined) {
  const normalizedQuery = normalizeSearchText(query);
  const normalizedCandidate = normalizeSearchText(candidate);

  if (!normalizedQuery || !normalizedCandidate) {
    return 0;
  }

  if (normalizedCandidate === normalizedQuery) {
    return 400;
  }

  if (normalizedCandidate.startsWith(`${normalizedQuery} `)) {
    return 320;
  }

  if (normalizedCandidate.startsWith(normalizedQuery)) {
    return 280;
  }

  if (normalizedCandidate.includes(` ${normalizedQuery} `)) {
    return 220;
  }

  if (normalizedCandidate.includes(` ${normalizedQuery}`) || normalizedCandidate.includes(`${normalizedQuery} `)) {
    return 180;
  }

  if (normalizedCandidate.includes(normalizedQuery)) {
    return 120;
  }

  return 0;
}

type NotificationFilter = 'all' | 'unread';

type NotificationEventRow = {
  id: string;
  type: 'follow' | 'review_like' | 'review_comment' | 'list_like' | 'list_comment';
  createdAt: Date | string;
  actorId: string;
  releaseId: string | null;
  reviewId: string | null;
  listId: string | null;
  unread: boolean;
};

type NotificationFeedQueryRow = {
  events: NotificationEventRow[];
  total: number;
};

function notificationEventsSql(userId: string) {
  return Prisma.sql`
    SELECT
      'follow-' || follow."id" AS "id",
      'follow'::text AS "type",
      follow."createdAt",
      follow."followerId" AS "actorId",
      NULL::text AS "releaseId",
      NULL::text AS "reviewId",
      NULL::text AS "listId"
    FROM user_follows AS follow
    WHERE follow."followingId" = ${userId}
      AND follow."followerId" <> ${userId}

    UNION ALL

    SELECT
      'review-like-' || review_like."id",
      'review_like'::text,
      review_like."createdAt",
      review_like."userId",
      review."releaseId",
      review."id",
      NULL::text
    FROM review_likes AS review_like
    INNER JOIN reviews AS review ON review."id" = review_like."reviewId"
    WHERE review."userId" = ${userId}
      AND review_like."userId" <> ${userId}

    UNION ALL

    SELECT
      'review-comment-' || review_comment."id",
      'review_comment'::text,
      review_comment."createdAt",
      review_comment."userId",
      review."releaseId",
      review."id",
      NULL::text
    FROM review_comments AS review_comment
    INNER JOIN reviews AS review ON review."id" = review_comment."reviewId"
    WHERE review."userId" = ${userId}
      AND review_comment."userId" <> ${userId}

    UNION ALL

    SELECT
      'list-like-' || list_like."id",
      'list_like'::text,
      list_like."createdAt",
      list_like."userId",
      NULL::text,
      NULL::text,
      list."id"
    FROM list_likes AS list_like
    INNER JOIN lists AS list ON list."id" = list_like."listId"
    WHERE list."userId" = ${userId}
      AND list_like."userId" <> ${userId}

    UNION ALL

    SELECT
      'list-comment-' || list_comment."id",
      'list_comment'::text,
      list_comment."createdAt",
      list_comment."userId",
      NULL::text,
      NULL::text,
      list."id"
    FROM list_comments AS list_comment
    INNER JOIN lists AS list ON list."id" = list_comment."listId"
    WHERE list."userId" = ${userId}
      AND list_comment."userId" <> ${userId}
  `;
}

class UserController {
  constructor() {
    this.checkUsernameAvailability = this.checkUsernameAvailability.bind(this);
    this.searchUsers = this.searchUsers.bind(this);
    this.getMemberDirectory = this.getMemberDirectory.bind(this);
    this.getProfile = this.getProfile.bind(this);
    this.updateProfile = this.updateProfile.bind(this);
    this.uploadAvatar = this.uploadAvatar.bind(this);
    this.getUserById = this.getUserById.bind(this);
    this.followUser = this.followUser.bind(this);
    this.unfollowUser = this.unfollowUser.bind(this);
    this.getFollowers = this.getFollowers.bind(this);
    this.getFollowing = this.getFollowing.bind(this);
    this.getUserReviews = this.getUserReviews.bind(this);
    this.getUserDiary = this.getUserDiary.bind(this);
    this.getUserFavorites = this.getUserFavorites.bind(this);
    this.getUserReleaseLikes = this.getUserReleaseLikes.bind(this);
    this.getUserListenedReleases = this.getUserListenedReleases.bind(this);
    this.addFavoriteRelease = this.addFavoriteRelease.bind(this);
    this.removeFavoriteRelease = this.removeFavoriteRelease.bind(this);
    this.addFavoriteArtist = this.addFavoriteArtist.bind(this);
    this.removeFavoriteArtist = this.removeFavoriteArtist.bind(this);
    this.getUserWantToHear = this.getUserWantToHear.bind(this);
    this.getUserLists = this.getUserLists.bind(this);
    this.getUserStats = this.getUserStats.bind(this);
    this.getMyNotifications = this.getMyNotifications.bind(this);
    this.markNotificationsRead = this.markNotificationsRead.bind(this);
    this.markNotificationReadState = this.markNotificationReadState.bind(this);
  }

  async checkUsernameAvailability(req: Request, res: Response, next: NextFunction) {
    try {
      const currentUserId = (req as AuthRequest).user?.id;
      const rawUsername = String(req.query.username || '').trim();

      if (!rawUsername) {
        return next(createError('Username is required', 400));
      }

      if (rawUsername.length < USERNAME_MIN_LENGTH || rawUsername.length > USERNAME_MAX_LENGTH) {
        res.json({
          success: true,
          data: {
            available: false,
            valid: false,
            normalized: rawUsername,
            reason: `Username must be between ${USERNAME_MIN_LENGTH} and ${USERNAME_MAX_LENGTH} characters`,
          },
        });
        return;
      }

      if (!USERNAME_REGEX.test(rawUsername)) {
        res.json({
          success: true,
          data: {
            available: false,
            valid: false,
            normalized: rawUsername,
            reason: 'Username can only include letters, numbers, periods, hyphens, and underscores',
          },
        });
        return;
      }

      if (isReservedUsername(rawUsername)) {
        res.json({
          success: true,
          data: {
            available: false,
            valid: false,
            normalized: rawUsername,
            reason: 'This username is reserved. Please choose another one.',
          },
        });
        return;
      }

      const existingUsernameUser = await prisma.user.findFirst({
        where: {
          id: { not: currentUserId || undefined },
          username: { equals: rawUsername, mode: 'insensitive' },
        },
        select: { id: true },
      });

      res.json({
        success: true,
        data: {
          available: !existingUsernameUser,
          valid: true,
          normalized: rawUsername,
          reason: existingUsernameUser ? 'That username is already taken' : null,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async searchUsers(req: Request, res: Response, next: NextFunction) {
    try {
      const { q: query, limit = '10', offset = '0' } = req.query;
      const currentUserId = (req as AuthRequest).user?.id;

      if (!query || typeof query !== 'string') {
        return next(createError('Search query is required', 400));
      }

      const parsedLimit = Math.min(parseInt(limit as string, 10), 50);
      const parsedOffset = parseInt(offset as string, 10);
      const fetchLimit = Math.min(Math.max(parsedLimit * 3, parsedLimit), 50);
      const whereClause = {
        OR: [
          { username: { contains: query, mode: 'insensitive' as const } },
          { displayName: { contains: query, mode: 'insensitive' as const } },
        ],
      };

      const [users, total] = await Promise.all([
        prisma.user.findMany({
          where: whereClause,
          orderBy: [{ displayName: 'asc' }, { username: 'asc' }],
          take: fetchLimit,
          skip: parsedOffset,
          select: {
            id: true,
            username: true,
            displayName: true,
            bio: true,
            avatarUrl: true,
            createdAt: true,
            _count: {
              select: {
                followers: true,
                following: true,
                reviews: true,
              },
            },
          },
        }),
        prisma.user.count({ where: whereClause }),
      ]);

      const sortedUsers = [...users].sort((left, right) => {
        const leftScore = Math.max(
          scoreQueryMatch(query, left.displayName),
          scoreQueryMatch(query, left.username),
        );
        const rightScore = Math.max(
          scoreQueryMatch(query, right.displayName),
          scoreQueryMatch(query, right.username),
        );

        if (rightScore !== leftScore) {
          return rightScore - leftScore;
        }

        const leftName = normalizeSearchText(left.displayName || left.username);
        const rightName = normalizeSearchText(right.displayName || right.username);
        return leftName.localeCompare(rightName);
      }).slice(0, parsedLimit);

      const relationshipMap = await this.getRelationshipMap(currentUserId, sortedUsers.map((user) => user.id));

      res.json({
        success: true,
        data: sortedUsers.map((user) => ({
          ...serializeUserSummary(user),
          counts: {
            followers: user._count.followers,
            following: user._count.following,
            reviews: user._count.reviews,
          },
          ...relationshipMap.get(user.id),
        })),
        pagination: {
          page: Math.floor(parsedOffset / parsedLimit) + 1,
          limit: parsedLimit,
          total,
          totalPages: Math.ceil(total / parsedLimit),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getMemberDirectory(req: Request, res: Response, next: NextFunction) {
    try {
      const { q: query, sort = 'popular', limit = '18', offset = '0' } = req.query;
      const currentUserId = (req as AuthRequest).user?.id;
      const parsedLimit = Math.min(Math.max(parseInt(limit as string, 10) || 18, 1), 50);
      const parsedOffset = Math.max(parseInt(offset as string, 10) || 0, 0);
      const directorySort = sort === 'new' || sort === 'network' ? sort : 'popular';
      const normalizedQuery = typeof query === 'string' ? query.trim() : '';

      const andFilters: Prisma.UserWhereInput[] = [];

      if (normalizedQuery) {
        andFilters.push({
          OR: [
            { username: { contains: normalizedQuery, mode: 'insensitive' } },
            { displayName: { contains: normalizedQuery, mode: 'insensitive' } },
          ],
        });
      }

      if (currentUserId) {
        andFilters.push({ id: { not: currentUserId } });
      }

      if (directorySort === 'network') {
        if (!currentUserId) {
          res.json({
            success: true,
            data: [],
            pagination: {
              page: Math.floor(parsedOffset / parsedLimit) + 1,
              limit: parsedLimit,
              total: 0,
              totalPages: 0,
            },
          });
          return;
        }

        andFilters.push({
          followers: {
            some: {
              followerId: currentUserId,
            },
          },
        });
      }

      const whereClause: Prisma.UserWhereInput = andFilters.length ? { AND: andFilters } : {};
      const orderBy: Prisma.UserOrderByWithRelationInput[] = directorySort === 'popular'
        ? [
          { followers: { _count: 'desc' } },
          { reviews: { _count: 'desc' } },
          { createdAt: 'desc' },
        ]
        : [{ createdAt: 'desc' }];

      const [users, total] = await Promise.all([
        prisma.user.findMany({
          where: whereClause,
          orderBy,
          take: parsedLimit,
          skip: parsedOffset,
          select: {
            id: true,
            username: true,
            displayName: true,
            bio: true,
            avatarUrl: true,
            createdAt: true,
            _count: {
              select: {
                followers: true,
                following: true,
                reviews: true,
                diaryEntries: true,
              },
            },
            reviews: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: {
                id: true,
                createdAt: true,
                release: {
                  select: {
                    id: true,
                    title: true,
                  },
                },
              },
            },
            diaryEntries: {
              orderBy: { listenedAt: 'desc' },
              take: 1,
              select: {
                id: true,
                listenedAt: true,
                release: {
                  select: {
                    id: true,
                    slug: true,
                    title: true,
                  },
                },
              },
            },
          },
        }),
        prisma.user.count({ where: whereClause }),
      ]);

      const relationshipMap = await this.getRelationshipMap(currentUserId, users.map((user) => user.id));

      res.json({
        success: true,
        data: users.map((user) => {
          const latestReview = user.reviews[0];
          const latestDiary = user.diaryEntries[0];
          const reviewDate = latestReview ? new Date(latestReview.createdAt).getTime() : 0;
          const diaryDate = latestDiary ? new Date(latestDiary.listenedAt).getTime() : 0;
          const recentActivity = reviewDate >= diaryDate && latestReview
            ? {
              type: 'review',
              text: `Reviewed ${latestReview.release.title}`,
              targetUrl: `/reviews/${latestReview.id}`,
              createdAt: latestReview.createdAt,
            }
            : latestDiary
              ? {
                type: 'diary',
                text: `Logged ${latestDiary.release.title}`,
                targetUrl: `/release/${latestDiary.release.slug || latestDiary.release.id}`,
                createdAt: latestDiary.listenedAt,
              }
              : null;

          return {
            ...serializeUserSummary(user),
            counts: {
              followers: user._count.followers,
              following: user._count.following,
              reviews: user._count.reviews,
              diaryEntries: user._count.diaryEntries,
            },
            recentActivity,
            ...relationshipMap.get(user.id),
          };
        }),
        pagination: {
          page: Math.floor(parsedOffset / parsedLimit) + 1,
          limit: parsedLimit,
          total,
          totalPages: Math.ceil(total / parsedLimit),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as AuthRequest).user!.id;
      const payload = await this.buildProfilePayload(userId, userId);

      if (!payload) {
        return next(createError('User not found', 404));
      }

      res.json({ success: true, data: payload });
    } catch (error) {
      next(error);
    }
  }

  async updateProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as AuthRequest).user!.id;
      const { username, displayName, bio, avatarUrl, commentPermission } = req.body;
      const normalizedUsername = typeof username === 'string' ? username.trim() : undefined;
      const normalizedAvatarUrl = typeof avatarUrl === 'string' ? avatarUrl.trim() : undefined;

      if (normalizedUsername !== undefined) {
        if (normalizedUsername.length < USERNAME_MIN_LENGTH || normalizedUsername.length > USERNAME_MAX_LENGTH) {
          return next(createError(`Username must be between ${USERNAME_MIN_LENGTH} and ${USERNAME_MAX_LENGTH} characters`, 400));
        }

        if (!USERNAME_REGEX.test(normalizedUsername)) {
          return next(createError('Username can only include letters, numbers, periods, hyphens, and underscores', 400));
        }

        if (isReservedUsername(normalizedUsername)) {
          return next(createError('This username is reserved. Please choose another one.', 400));
        }

        const existingUsernameUser = await prisma.user.findFirst({
          where: {
            id: { not: userId },
            username: { equals: normalizedUsername, mode: 'insensitive' },
          },
          select: { id: true },
        });

        if (existingUsernameUser) {
          return next(createError('That username is already taken', 409));
        }
      }

      if (normalizedAvatarUrl) {
        const isHttpImage = /^https?:\/\/.+/i.test(normalizedAvatarUrl);
        const isLocalUpload = /^https?:\/\/.+\/uploads\/avatars\/.+/i.test(normalizedAvatarUrl) || /^\/uploads\/avatars\/.+/i.test(normalizedAvatarUrl);

        if (!isHttpImage && !isLocalUpload) {
          return next(createError('Profile picture must be an image URL or uploaded image.', 400));
        }

        if (normalizedAvatarUrl.length > 4_000) {
          return next(createError('Profile picture is too large. Please choose a smaller image.', 400));
        }
      }

      const existingUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { avatarUrl: true },
      });

      if (existingUser?.avatarUrl && existingUser.avatarUrl !== normalizedAvatarUrl) {
        await this.deleteStoredAvatar(existingUser.avatarUrl);
      }

      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: {
          username: normalizedUsername || undefined,
          displayName,
          bio,
          avatarUrl: normalizedAvatarUrl || null,
          commentPermission: commentPermission || undefined,
        },
        select: {
          id: true,
          email: true,
          username: true,
          displayName: true,
          bio: true,
          avatarUrl: true,
          commentPermission: true,
          createdAt: true,
        },
      });

      res.json({ success: true, data: updatedUser });
    } catch (error) {
      next(error);
    }
  }

  async uploadAvatar(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as AuthRequest).user!.id;
      const { imageDataUrl } = req.body;

      if (!imageDataUrl || typeof imageDataUrl !== 'string') {
        return next(createError('Image data is required.', 400));
      }

      const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) {
        return next(createError('Uploaded avatar must be a valid image.', 400));
      }

      const mimeType = match[1];
      const base64Data = match[2];
      const extension = this.getAvatarExtension(mimeType);

      if (!extension) {
        return next(createError('Only PNG, JPG, WebP, and GIF avatars are supported.', 400));
      }

      const buffer = Buffer.from(base64Data, 'base64');
      if (buffer.length > 2 * 1024 * 1024) {
        return next(createError('Uploaded avatar is too large. Please choose a smaller image.', 400));
      }

      await fs.mkdir(AVATAR_UPLOAD_DIR, { recursive: true });

      const existingUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { avatarUrl: true },
      });

      const fileName = `${userId}-${randomUUID()}.${extension}`;
      const filePath = path.join(AVATAR_UPLOAD_DIR, fileName);
      await fs.writeFile(filePath, buffer);

      if (existingUser?.avatarUrl) {
        await this.deleteStoredAvatar(existingUser.avatarUrl);
      }

      const avatarUrl = `${getPublicApiUrl(req)}/uploads/avatars/${fileName}`;

      res.json({
        success: true,
        data: { avatarUrl },
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserById(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const currentUserId = (req as AuthRequest).user?.id;
      const payload = await this.buildProfilePayload(id, currentUserId);

      if (!payload) {
        return next(createError('User not found', 404));
      }

      res.json({ success: true, data: payload });
    } catch (error) {
      next(error);
    }
  }

  async followUser(req: Request, res: Response, next: NextFunction) {
    try {
      const currentUserId = (req as AuthRequest).user!.id;
      const targetUser = await prisma.user.findFirst({
        where: {
          OR: [
            { id: req.params.id },
            { username: { equals: req.params.id, mode: 'insensitive' } },
          ],
        },
        select: { id: true },
      });
      if (!targetUser) {
        return next(createError('User not found', 404));
      }

      const id = targetUser.id;
      if (currentUserId === id) {
        return next(createError('You cannot follow yourself', 400));
      }

      await prisma.userFollow.upsert({
        where: {
          followerId_followingId: {
            followerId: currentUserId,
            followingId: id,
          },
        },
        update: {},
        create: {
          followerId: currentUserId,
          followingId: id,
        },
      });

      const relationship = await this.getRelationshipSnapshot(currentUserId, id);
      res.json({ success: true, data: relationship });
    } catch (error) {
      next(error);
    }
  }

  async unfollowUser(req: Request, res: Response, next: NextFunction) {
    try {
      const currentUserId = (req as AuthRequest).user!.id;
      const id = await resolveUserIdOrFallback(req.params.id);

      const existing = await prisma.userFollow.findUnique({
        where: {
          followerId_followingId: {
            followerId: currentUserId,
            followingId: id,
          },
        },
      });

      if (existing) {
        await prisma.userFollow.delete({ where: { id: existing.id } });
      }

      const relationship = await this.getRelationshipSnapshot(currentUserId, id);
      res.json({ success: true, data: relationship });
    } catch (error) {
      next(error);
    }
  }

  async getFollowers(req: Request, res: Response, next: NextFunction) {
    try {
      const id = await resolveUserIdOrFallback(req.params.id);
      const currentUserId = (req as AuthRequest).user?.id;
      const { limit = '20', offset = '0' } = req.query;
      const parsedLimit = Math.min(parseInt(limit as string, 10), 50);
      const parsedOffset = parseInt(offset as string, 10);

      const [follows, total] = await Promise.all([
        prisma.userFollow.findMany({
          where: { followingId: id },
          include: {
            follower: {
              select: {
                id: true,
                username: true,
                displayName: true,
                bio: true,
                avatarUrl: true,
                createdAt: true,
                _count: {
                  select: {
                    followers: true,
                    following: true,
                  },
                },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: parsedLimit,
          skip: parsedOffset,
        }),
        prisma.userFollow.count({ where: { followingId: id } }),
      ]);

      const users = follows.map((follow) => follow.follower);
      const relationshipMap = await this.getRelationshipMap(currentUserId, users.map((user) => user.id));

      res.json({
        success: true,
        data: users.map((user) => ({
          ...serializeUserSummary(user),
          counts: {
            followers: user._count.followers,
            following: user._count.following,
          },
          ...relationshipMap.get(user.id),
        })),
        pagination: {
          page: Math.floor(parsedOffset / parsedLimit) + 1,
          limit: parsedLimit,
          total,
          totalPages: Math.ceil(total / parsedLimit),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getFollowing(req: Request, res: Response, next: NextFunction) {
    try {
      const id = await resolveUserIdOrFallback(req.params.id);
      const currentUserId = (req as AuthRequest).user?.id;
      const { limit = '20', offset = '0' } = req.query;
      const parsedLimit = Math.min(parseInt(limit as string, 10), 50);
      const parsedOffset = parseInt(offset as string, 10);

      const [follows, total] = await Promise.all([
        prisma.userFollow.findMany({
          where: { followerId: id },
          include: {
            following: {
              select: {
                id: true,
                username: true,
                displayName: true,
                bio: true,
                avatarUrl: true,
                createdAt: true,
                _count: {
                  select: {
                    followers: true,
                    following: true,
                  },
                },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: parsedLimit,
          skip: parsedOffset,
        }),
        prisma.userFollow.count({ where: { followerId: id } }),
      ]);

      const users = follows.map((follow) => follow.following);
      const relationshipMap = await this.getRelationshipMap(currentUserId, users.map((user) => user.id));

      res.json({
        success: true,
        data: users.map((user) => ({
          ...serializeUserSummary(user),
          counts: {
            followers: user._count.followers,
            following: user._count.following,
          },
          ...relationshipMap.get(user.id),
        })),
        pagination: {
          page: Math.floor(parsedOffset / parsedLimit) + 1,
          limit: parsedLimit,
          total,
          totalPages: Math.ceil(total / parsedLimit),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserReviews(req: Request, res: Response, next: NextFunction) {
    try {
      const id = await resolveUserIdOrFallback(req.params.id);
      const { limit = '10', offset = '0' } = req.query;
      const currentUserId = (req as AuthRequest).user?.id;
      const parsedLimit = Math.min(parseInt(limit as string, 10), 50);
      const parsedOffset = parseInt(offset as string, 10);

      const reviews = await prisma.review.findMany({
        where: { userId: id },
        include: reviewInclude,
        orderBy: { createdAt: 'desc' },
        take: parsedLimit,
        skip: parsedOffset,
      });

      const likedReviewIds = new Set<string>();
      if (currentUserId && reviews.length > 0) {
        const likes = await prisma.reviewLike.findMany({
          where: {
            userId: currentUserId,
            reviewId: { in: reviews.map((review) => review.id) },
          },
          select: { reviewId: true },
        });
        for (const like of likes) {
          likedReviewIds.add(like.reviewId);
        }
      }

      const total = await prisma.review.count({ where: { userId: id } });
      res.json({
        success: true,
        data: reviews.map((review) => serializeReview(review, likedReviewIds.has(review.id))),
        pagination: {
          page: Math.floor(parsedOffset / parsedLimit) + 1,
          limit: parsedLimit,
          total,
          totalPages: Math.ceil(total / parsedLimit),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserDiary(req: Request, res: Response, next: NextFunction) {
    try {
      const id = await resolveUserIdOrFallback(req.params.id);
      const { limit = '10', offset = '0' } = req.query;
      const parsedLimit = Math.min(parseInt(limit as string, 10), 50);
      const parsedOffset = parseInt(offset as string, 10);

      const diaryEntries = await prisma.diaryEntry.findMany({
        where: { userId: id },
        include: {
          release: {
            include: releaseSummaryInclude,
          },
          review: {
            include: reviewInclude,
          },
        },
        orderBy: { listenedAt: 'desc' },
        take: parsedLimit,
        skip: parsedOffset,
      });

      const total = await prisma.diaryEntry.count({ where: { userId: id } });
      res.json({
        success: true,
        data: diaryEntries.map((entry) => ({
          ...entry,
          release: serializeReleaseSummary(entry.release),
          review: entry.review ? serializeReview(entry.review, false) : null,
        })),
        pagination: {
          page: Math.floor(parsedOffset / parsedLimit) + 1,
          limit: parsedLimit,
          total,
          totalPages: Math.ceil(total / parsedLimit),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserFavorites(req: Request, res: Response, next: NextFunction) {
    try {
      const id = await resolveUserIdOrFallback(req.params.id);
      res.json({ success: true, data: await this.buildCuratedFavoritesPayload(id) });
    } catch (error) {
      next(error);
    }
  }

  async getUserReleaseLikes(req: Request, res: Response, next: NextFunction) {
    try {
      const id = await resolveUserIdOrFallback(req.params.id);
      const { limit = '12', offset = '0' } = req.query;
      const parsedLimit = Math.min(parseInt(limit as string, 10), 50);
      const parsedOffset = parseInt(offset as string, 10);

      const [likes, total] = await Promise.all([
        prisma.releaseLike.findMany({
          where: { userId: id },
          include: {
            release: {
              include: releaseSummaryInclude,
            },
          },
          orderBy: { createdAt: 'desc' },
          take: parsedLimit,
          skip: parsedOffset,
        }),
        prisma.releaseLike.count({ where: { userId: id } }),
      ]);

      res.json({
        success: true,
        data: likes.map((like) => ({
          ...like,
          release: {
            ...serializeReleaseSummary(like.release),
            isLiked: true,
          },
        })),
        pagination: {
          page: Math.floor(parsedOffset / parsedLimit) + 1,
          limit: parsedLimit,
          total,
          totalPages: Math.ceil(total / parsedLimit),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserListenedReleases(req: Request, res: Response, next: NextFunction) {
    try {
      const id = await resolveUserIdOrFallback(req.params.id);
      const parsedLimit = Math.min(Math.max(parseInt(String(req.query.limit || '18'), 10) || 18, 1), 60);
      const parsedOffset = Math.max(parseInt(String(req.query.offset || '0'), 10) || 0, 0);

      const [listens, total] = await Promise.all([
        prisma.releaseListen.findMany({
          where: { userId: id },
          include: {
            release: {
              include: releaseSummaryInclude,
            },
          },
          orderBy: { createdAt: 'desc' },
          take: parsedLimit,
          skip: parsedOffset,
        }),
        prisma.releaseListen.count({ where: { userId: id } }),
      ]);

      const releaseIds = listens.map((entry) => entry.releaseId);
      const [userRatings, userLikes] = releaseIds.length > 0
        ? await Promise.all([
            prisma.rating.findMany({
              where: { userId: id, releaseId: { in: releaseIds } },
              select: { id: true, releaseId: true, value: true },
            }),
            prisma.releaseLike.findMany({
              where: { userId: id, releaseId: { in: releaseIds } },
              select: { releaseId: true },
            }),
          ])
        : [[], []];

      const ratingByRelease = new Map(userRatings.map((rating) => [rating.releaseId, { id: rating.id, value: rating.value }]));
      const likedReleaseIds = new Set(userLikes.map((like) => like.releaseId));

      res.json({
        success: true,
        data: listens.map((entry: any) => ({
          id: entry.id,
          createdAt: entry.createdAt,
          release: {
            ...serializeReleaseSummary(entry.release),
            userRating: ratingByRelease.get(entry.releaseId) ?? null,
            isLiked: likedReleaseIds.has(entry.releaseId),
            isListened: true,
          },
        })),
        pagination: {
          page: Math.floor(parsedOffset / parsedLimit) + 1,
          limit: parsedLimit,
          total,
          totalPages: Math.ceil(total / parsedLimit),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async addFavoriteRelease(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as AuthRequest).user!.id;
      const { releaseId, section } = req.body as { releaseId?: string; section?: 'ALBUMS' | 'SONGS' };

      if (!releaseId || !section || !['ALBUMS', 'SONGS'].includes(section)) {
        return next(createError('A release and favorite section are required', 400));
      }

      const release = await prisma.release.findUnique({ where: { id: releaseId } });
      if (!release) {
        return next(createError('Release not found', 404));
      }

      if (section === 'SONGS' && release.type !== 'SINGLE') {
        return next(createError('Only songs can be added to favorite songs', 400));
      }

      if (section === 'ALBUMS' && release.type === 'SINGLE') {
        return next(createError('Songs belong in favorite songs, not favorite albums', 400));
      }

      const existingFavorite = await prisma.favorite.findUnique({
        where: {
          userId_releaseId: {
            userId,
            releaseId,
          },
        },
      });

      if (existingFavorite) {
        return next(createError('Release already in your curated favorites', 409));
      }

      const currentCount = await prisma.favorite.count({
        where: { userId, section },
      });

      if (currentCount >= 4) {
        return next(createError(`Maximum 4 entries allowed in favorite ${section === 'ALBUMS' ? 'albums' : 'songs'}`, 400));
      }

      const favorite = await prisma.favorite.create({
        data: {
          userId,
          releaseId,
          section,
          position: currentCount + 1,
        },
        include: {
          release: {
            include: releaseSummaryInclude,
          },
        },
      });

      res.json({
        success: true,
        data: {
          ...favorite,
          release: serializeReleaseSummary(favorite.release),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async removeFavoriteRelease(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as AuthRequest).user!.id;
      const { releaseId } = req.params;

      const favorite = await prisma.favorite.findUnique({
        where: {
          userId_releaseId: {
            userId,
            releaseId,
          },
        },
      });

      if (!favorite) {
        return next(createError('Favorite release not found', 404));
      }

      await prisma.$transaction(async (tx) => {
        await tx.favorite.delete({ where: { id: favorite.id } });
        const remainingFavorites = await tx.favorite.findMany({
          where: { userId, section: favorite.section },
          orderBy: { position: 'asc' },
        });

        for (let index = 0; index < remainingFavorites.length; index += 1) {
          await tx.favorite.update({
            where: { id: remainingFavorites[index].id },
            data: { position: index + 1 },
          });
        }
      });

      res.json({ success: true, message: 'Favorite release removed' });
    } catch (error) {
      next(error);
    }
  }

  async addFavoriteArtist(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as AuthRequest).user!.id;
      const { artistId } = req.body as { artistId?: string };

      if (!artistId) {
        return next(createError('Artist is required', 400));
      }

      const artist = await prisma.artist.findUnique({ where: { id: artistId } });
      if (!artist) {
        return next(createError('Artist not found', 404));
      }

      const existingFavorite = await prisma.favoriteArtist.findUnique({
        where: {
          userId_artistId: {
            userId,
            artistId,
          },
        },
      });

      if (existingFavorite) {
        return next(createError('Artist already in your curated favorites', 409));
      }

      const currentCount = await prisma.favoriteArtist.count({ where: { userId } });
      if (currentCount >= 4) {
        return next(createError('Maximum 4 favorite artists allowed', 400));
      }

      const favoriteArtist = await prisma.favoriteArtist.create({
        data: {
          userId,
          artistId,
          position: currentCount + 1,
        },
        include: {
          artist: true,
        },
      });

      res.json({
        success: true,
        data: {
          ...favoriteArtist,
          artist: serializeArtistSummary(favoriteArtist.artist),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async removeFavoriteArtist(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as AuthRequest).user!.id;
      const { artistId } = req.params;

      const favoriteArtist = await prisma.favoriteArtist.findUnique({
        where: {
          userId_artistId: {
            userId,
            artistId,
          },
        },
      });

      if (!favoriteArtist) {
        return next(createError('Favorite artist not found', 404));
      }

      await prisma.$transaction(async (tx) => {
        await tx.favoriteArtist.delete({ where: { id: favoriteArtist.id } });
        const remainingArtists = await tx.favoriteArtist.findMany({
          where: { userId },
          orderBy: { position: 'asc' },
        });

        for (let index = 0; index < remainingArtists.length; index += 1) {
          await tx.favoriteArtist.update({
            where: { id: remainingArtists[index].id },
            data: { position: index + 1 },
          });
        }
      });

      res.json({ success: true, message: 'Favorite artist removed' });
    } catch (error) {
      next(error);
    }
  }

  async getUserWantToHear(req: Request, res: Response, next: NextFunction) {
    try {
      const id = await resolveUserIdOrFallback(req.params.id);
      const { limit = '12', offset = '0' } = req.query;
      const parsedLimit = Math.min(parseInt(limit as string, 10), 50);
      const parsedOffset = parseInt(offset as string, 10);

      const [items, total] = await Promise.all([
        prisma.wantToHear.findMany({
          where: { userId: id },
          include: {
            release: {
              include: releaseSummaryInclude,
            },
          },
          orderBy: { createdAt: 'desc' },
          take: parsedLimit,
          skip: parsedOffset,
        }),
        prisma.wantToHear.count({ where: { userId: id } }),
      ]);

      res.json({
        success: true,
        data: items.map((item) => ({
          ...item,
          release: serializeReleaseSummary(item.release),
        })),
        pagination: {
          page: Math.floor(parsedOffset / parsedLimit) + 1,
          limit: parsedLimit,
          total,
          totalPages: Math.ceil(total / parsedLimit),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getMyNotifications(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as AuthRequest).user!.id;
      const { limit = '20', offset = '0', filter = 'all' } = req.query;
      const requestedLimit = Number.parseInt(String(limit), 10);
      const requestedOffset = Number.parseInt(String(offset), 10);
      const parsedLimit = Math.max(1, Math.min(Number.isFinite(requestedLimit) ? requestedLimit : 20, 50));
      const parsedOffset = Math.max(Number.isFinite(requestedOffset) ? requestedOffset : 0, 0);
      const notificationFilter: NotificationFilter = filter === 'unread' ? 'unread' : 'all';
      const { notifications, total } = await this.buildNotificationsFeed(
        userId,
        parsedLimit,
        parsedOffset,
        notificationFilter,
      );

      res.setHeader('Cache-Control', 'private, no-store');

      res.json({
        success: true,
        data: notifications,
        pagination: {
          page: Math.floor(parsedOffset / parsedLimit) + 1,
          limit: parsedLimit,
          total,
          totalPages: Math.ceil(total / parsedLimit) || 1,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async markNotificationsRead(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as AuthRequest).user!.id;
      const { state = 'read' } = req.body ?? {};

      if (state === 'unread') {
        await prisma.notificationRead.deleteMany({
          where: { userId },
        });
      } else {
        const events = notificationEventsSql(userId);
        await prisma.$executeRaw(Prisma.sql`
          WITH notification_events AS (${events})
          INSERT INTO notification_reads ("id", "createdAt", "userId", "notificationKey")
          SELECT
            'notification-read:' || md5(${userId} || ':' || event."id"),
            CURRENT_TIMESTAMP,
            ${userId},
            event."id"
          FROM notification_events AS event
          ON CONFLICT ("userId", "notificationKey") DO NOTHING
        `);
      }

      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  }

  async markNotificationReadState(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as AuthRequest).user!.id;
      const { notificationId } = req.params;
      const { state = 'read' } = req.body ?? {};

      if (!notificationId) {
        return next(createError('Notification id is required', 400));
      }

      if (state === 'unread') {
        await prisma.notificationRead.deleteMany({
          where: {
            userId,
            notificationKey: notificationId,
          },
        });
      } else {
        await prisma.notificationRead.upsert({
          where: {
            userId_notificationKey: {
              userId,
              notificationKey: notificationId,
            },
          },
          update: {},
          create: {
            userId,
            notificationKey: notificationId,
          },
        });
      }

      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  }

  async getUserLists(req: Request, res: Response, next: NextFunction) {
    try {
      const id = await resolveUserIdOrFallback(req.params.id);
      const { limit = '10', offset = '0' } = req.query;
      const currentUserId = (req as AuthRequest).user?.id;
      const parsedLimit = Math.min(parseInt(limit as string, 10), 50);
      const parsedOffset = parseInt(offset as string, 10);
      const whereClause = {
        userId: id,
        ...(currentUserId !== id ? { isPublic: true } : {}),
      };

      const lists = await prisma.list.findMany({
        where: whereClause,
        include: {
          user: {
            select: {
              id: true,
              username: true,
              displayName: true,
            },
          },
          _count: {
            select: {
              items: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: parsedLimit,
        skip: parsedOffset,
      });

      const total = await prisma.list.count({ where: whereClause });
      res.json({
        success: true,
        data: lists.map((list) => ({
          ...list,
          itemsCount: list._count.items,
        })),
        pagination: {
          page: Math.floor(parsedOffset / parsedLimit) + 1,
          limit: parsedLimit,
          total,
          totalPages: Math.ceil(total / parsedLimit),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  private getAvatarExtension(mimeType: string) {
    const mimeMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
    };

    return mimeMap[mimeType.toLowerCase()] || null;
  }

  private async deleteStoredAvatar(avatarUrl: string | null | undefined) {
    if (!avatarUrl) {
      return;
    }

    try {
      const parsedUrl = new URL(avatarUrl, 'http://localhost');
      if (!parsedUrl.pathname.startsWith('/uploads/avatars/')) {
        return;
      }

      const safeName = path.basename(parsedUrl.pathname);
      const targetPath = path.join(AVATAR_UPLOAD_DIR, safeName);
      await fs.unlink(targetPath);
    } catch (error: any) {
      if (error?.code !== 'ENOENT') {
        throw error;
      }
    }
  }

  private async buildProfilePayload(targetUserId: string, currentUserId?: string | null) {
    const currentYearStart = new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1));
    const userSelect = {
      id: true,
      username: true,
      displayName: true,
      bio: true,
      avatarUrl: true,
      commentPermission: true,
      createdAt: true,
      _count: {
        select: {
          reviews: true,
          ratings: true,
          diaryEntries: true,
          lists: true,
          followers: true,
          following: true,
        },
      },
    };
    let user = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: userSelect,
    });
    if (!user) {
      user = await prisma.user.findFirst({
        where: { username: { equals: targetUserId, mode: 'insensitive' } },
        select: userSelect,
      });
    }

    if (!user) {
      return null;
    }

    const [wantToHearCount, thisYearDiaryEntries, listenedCount, ratingBuckets] = await Promise.all([
      prisma.wantToHear.count({
        where: { userId: user.id },
      }),
      prisma.diaryEntry.count({
        where: {
          userId: user.id,
          listenedAt: { gte: currentYearStart },
        },
      }),
      prisma.releaseListen.count({
        where: { userId: user.id },
      }),
      prisma.rating.groupBy({
        by: ['value'],
        where: { userId: user.id },
        _count: { value: true },
      }),
    ]);

    const bucketMap = new Map(
      (ratingBuckets || []).map((row: { value: number; _count: { value: number } }) => [Number(row.value), row._count.value]),
    );
    const ratingHistogram = Array.from({ length: 10 }, (_, index) => {
      const value = (index + 1) / 2;
      return {
        value,
        count: bucketMap.get(value) ?? 0,
      };
    });
    const ratingTotal = ratingHistogram.reduce((sum, bucket) => sum + bucket.count, 0);
    const ratingWeightedSum = ratingHistogram.reduce((sum, bucket) => sum + bucket.value * bucket.count, 0);
    const averageRating = ratingTotal > 0 ? Number((ratingWeightedSum / ratingTotal).toFixed(2)) : 0;

    const favorites = await this.buildCuratedFavoritesPayload(user.id);
    const likedReleasesCount = await prisma.releaseLike.count({
      where: { userId: user.id },
    });

    const relationship = await this.getRelationshipSnapshot(currentUserId, user.id);

    return {
      ...user,
      _count: {
        ...user._count,
        wantToHear: wantToHearCount,
        thisYearDiaryEntries,
        listened: listenedCount,
      },
      ratingHistogram,
      averageRating,
      favoriteAlbums: favorites.favoriteAlbums,
      favoriteSongs: favorites.favoriteSongs,
      favoriteArtists: favorites.favoriteArtists,
      counts: {
        followers: user._count.followers,
        following: user._count.following,
        likedReleases: likedReleasesCount,
      },
      ...relationship,
    };
  }

  private async buildCuratedFavoritesPayload(targetUserId: string) {
    const [favoriteReleases, favoriteArtists] = await Promise.all([
      prisma.favorite.findMany({
        where: { userId: targetUserId },
        include: {
          release: {
            include: releaseSummaryInclude,
          },
        },
        orderBy: [{ section: 'asc' }, { position: 'asc' }],
      }),
      prisma.favoriteArtist.findMany({
        where: { userId: targetUserId },
        include: {
          artist: true,
        },
        orderBy: { position: 'asc' },
      }),
    ]);

    return {
      favoriteAlbums: favoriteReleases
        .filter((favorite) => favorite.section === 'ALBUMS')
        .map((favorite) => ({
          ...favorite,
          release: serializeReleaseSummary(favorite.release),
        })),
      favoriteSongs: favoriteReleases
        .filter((favorite) => favorite.section === 'SONGS')
        .map((favorite) => ({
          ...favorite,
          release: serializeReleaseSummary(favorite.release),
        })),
      favoriteArtists: favoriteArtists.map((favoriteArtist) => ({
        ...favoriteArtist,
        artist: serializeArtistSummary(favoriteArtist.artist),
      })),
    };
  }

  private async buildNotificationsFeed(
    userId: string,
    limit: number,
    offset: number,
    filter: NotificationFilter,
  ) {
    const events = notificationEventsSql(userId);
    const unreadFilter = filter === 'unread'
      ? Prisma.sql`WHERE read_state."id" IS NULL`
      : Prisma.empty;
    const [result] = await prisma.$queryRaw<NotificationFeedQueryRow[]>(Prisma.sql`
      WITH notification_events AS (${events}),
      filtered_events AS (
        SELECT
          event.*,
          (read_state."id" IS NULL) AS "unread"
        FROM notification_events AS event
        LEFT JOIN notification_reads AS read_state
          ON read_state."userId" = ${userId}
          AND read_state."notificationKey" = event."id"
        ${unreadFilter}
      ),
      paged_events AS (
        SELECT *
        FROM filtered_events AS filtered_event
        ORDER BY filtered_event."createdAt" DESC, filtered_event."id" DESC
        LIMIT ${limit}
        OFFSET ${offset}
      )
      SELECT
        COALESCE(
          jsonb_agg(
            to_jsonb(paged_event)
            ORDER BY paged_event."createdAt" DESC, paged_event."id" DESC
          ),
          '[]'::jsonb
        ) AS "events",
        (SELECT COUNT(*)::int FROM filtered_events) AS "total"
      FROM paged_events AS paged_event
    `);
    const rows = result?.events ?? [];
    const total = result?.total ?? 0;

    const actorIds = [...new Set(rows.map((row) => row.actorId))];
    const releaseIds = [...new Set(rows.flatMap((row) => row.releaseId ? [row.releaseId] : []))];
    const listIds = [...new Set(rows.flatMap((row) => row.listId ? [row.listId] : []))];
    const [actors, releases, lists] = await Promise.all([
      prisma.user.findMany({
        where: { id: { in: actorIds } },
        select: {
          id: true,
          username: true,
          displayName: true,
          avatarUrl: true,
          createdAt: true,
        },
      }),
      prisma.release.findMany({
        where: { id: { in: releaseIds } },
        include: releaseSummaryInclude,
      }),
      prisma.list.findMany({
        where: { id: { in: listIds } },
        select: {
          id: true,
          slug: true,
          title: true,
        },
      }),
    ]);

    const actorsById = new Map(actors.map((actor) => [actor.id, actor]));
    const releasesById = new Map(releases.map((release) => [release.id, release]));
    const listsById = new Map(lists.map((list) => [list.id, list]));
    const notifications = rows.map((row) => {
      const actor = actorsById.get(row.actorId)!;
      const release = row.releaseId ? releasesById.get(row.releaseId) : null;
      const list = row.listId ? listsById.get(row.listId) : null;
      const actorName = actor.displayName || actor.username;

      if (row.type === 'follow') {
        return {
          id: row.id,
          type: row.type,
          createdAt: row.createdAt,
          user: serializeUserSummary(actor),
          text: `${actorName} followed you`,
          targetUrl: `/${actor.username}`,
          unread: row.unread,
        };
      }

      if (row.type === 'review_like' || row.type === 'review_comment') {
        const action = row.type === 'review_like' ? 'liked' : 'commented on';
        return {
          id: row.id,
          type: row.type,
          createdAt: row.createdAt,
          user: serializeUserSummary(actor),
          text: `${actorName} ${action} your review of ${release!.title}`,
          release: serializeReleaseSummary(release!),
          targetUrl: `/release/${release!.slug || release!.id}#review-${row.reviewId}`,
          unread: row.unread,
        };
      }

      const action = row.type === 'list_like' ? 'liked' : 'commented on';
      return {
        id: row.id,
        type: row.type,
        createdAt: row.createdAt,
        user: serializeUserSummary(actor),
        text: `${actorName} ${action} your list ${list!.title}`,
        list: list!,
        targetUrl: `/lists/${list!.slug || list!.id}`,
        unread: row.unread,
      };
    });

    return {
      notifications,
      total,
    };
  }

  private async getRelationshipMap(currentUserId: string | undefined, targetUserIds: string[]) {
    const map = new Map<string, { isFollowing: boolean; isFollowedBy: boolean; isFriend: boolean }>();

    for (const targetUserId of targetUserIds) {
      map.set(targetUserId, {
        isFollowing: false,
        isFollowedBy: false,
        isFriend: false,
      });
    }

    if (!currentUserId || targetUserIds.length === 0) {
      return map;
    }

    const [followingRows, followerRows] = await Promise.all([
      prisma.userFollow.findMany({
        where: {
          followerId: currentUserId,
          followingId: { in: targetUserIds },
        },
        select: { followingId: true },
      }),
      prisma.userFollow.findMany({
        where: {
          followerId: { in: targetUserIds },
          followingId: currentUserId,
        },
        select: { followerId: true },
      }),
    ]);

    const followingSet = new Set(followingRows.map((row) => row.followingId));
    const followerSet = new Set(followerRows.map((row) => row.followerId));

    for (const targetUserId of targetUserIds) {
      const isFollowing = followingSet.has(targetUserId);
      const isFollowedBy = followerSet.has(targetUserId);
      map.set(targetUserId, {
        isFollowing,
        isFollowedBy,
        isFriend: isFollowing && isFollowedBy,
      });
    }

    return map;
  }

  private async getRelationshipSnapshot(currentUserId: string | undefined | null, targetUserId: string) {
    if (!currentUserId || currentUserId === targetUserId) {
      return {
        isFollowing: false,
        isFollowedBy: false,
        isFriend: false,
      };
    }

    const relationMap = await this.getRelationshipMap(currentUserId, [targetUserId]);
    return relationMap.get(targetUserId) || {
      isFollowing: false,
      isFollowedBy: false,
      isFriend: false,
    };
  }

  async getUserStats(req: Request, res: Response, next: NextFunction) {
    try {
      const targetUserId = await resolveUserIdOrFallback(req.params.id);
      const currentUserId = (req as AuthRequest).user?.id;
      const rawYear = typeof req.query.year === 'string' ? req.query.year.trim() : '';
      const parsedYear = /^\d{4}$/.test(rawYear) ? Number.parseInt(rawYear, 10) : null;

      const user = await prisma.user.findUnique({
        where: { id: targetUserId },
        select: {
          id: true,
          username: true,
          displayName: true,
          avatarUrl: true,
          createdAt: true,
        },
      });

      if (!user) {
        return next(createError('User not found', 404));
      }

      const isSelf = currentUserId === user.id;

      const [diaryEntries, ratings, releaseListens, releaseLikes, reviews, lists]: [
        any[],
        any[],
        any[],
        any[],
        any[],
        any[],
      ] = await Promise.all([
        prisma.diaryEntry.findMany({
          where: { userId: user.id },
          select: {
            id: true,
            listenedAt: true,
            relisten: true,
            rating: true,
            tags: true,
            releaseId: true,
            release: {
              include: releaseSummaryInclude,
            },
          },
          orderBy: { listenedAt: 'desc' },
        }),
        prisma.rating.findMany({
          where: { userId: user.id },
          select: {
            id: true,
            value: true,
            createdAt: true,
            releaseId: true,
            release: {
              include: releaseSummaryInclude,
            },
          },
          orderBy: [{ value: 'desc' }, { updatedAt: 'desc' }],
        }),
        prisma.releaseListen.findMany({
          where: { userId: user.id },
          select: {
            releaseId: true,
            createdAt: true,
            release: {
              include: releaseSummaryInclude,
            },
          },
        }),
        prisma.releaseLike.findMany({
          where: { userId: user.id },
          select: { releaseId: true, createdAt: true },
        }),
        prisma.review.findMany({
          where: { userId: user.id },
          select: { id: true, createdAt: true, tags: true },
        }),
        prisma.list.findMany({
          where: { userId: user.id, ...(isSelf ? {} : { isPublic: true }) },
          select: { id: true, createdAt: true, tags: true },
        }),
      ]);

      const yearSet = new Set<number>();
      diaryEntries.forEach((entry) => yearSet.add(new Date(entry.listenedAt).getUTCFullYear()));
      ratings.forEach((rating) => yearSet.add(new Date(rating.createdAt).getUTCFullYear()));
      releaseListens.forEach((listen) => yearSet.add(new Date(listen.createdAt).getUTCFullYear()));
      const availableYears = Array.from(yearSet).sort((a, b) => b - a);

      const inSelectedYear = (value: Date | string) =>
        parsedYear === null || new Date(value).getUTCFullYear() === parsedYear;

      const scopedDiary = diaryEntries.filter((e) => inSelectedYear(e.listenedAt));
      const scopedRatings = ratings.filter((r) => inSelectedYear(r.createdAt));
      const scopedListens = releaseListens.filter((l) => inSelectedYear(l.createdAt));
      const scopedLikes = releaseLikes.filter((l) => inSelectedYear(l.createdAt));
      const scopedReviews = reviews.filter((r) => inSelectedYear(r.createdAt));
      const scopedLists = lists.filter((l) => inSelectedYear(l.createdAt));

      const ratingByReleaseId = new Map<string, number>();
      for (const r of ratings) {
        ratingByReleaseId.set(r.releaseId, r.value);
      }

      const distinctReleaseMap = new Map<string, any>();
      for (const entry of scopedDiary) {
        if (entry.release) distinctReleaseMap.set(entry.releaseId, entry.release);
      }
      for (const listen of scopedListens) {
        if (listen.release) distinctReleaseMap.set(listen.releaseId, listen.release);
      }
      for (const rating of scopedRatings) {
        if (rating.release) distinctReleaseMap.set(rating.releaseId, rating.release);
      }

      const ratingSum = scopedRatings.reduce((sum, r) => sum + r.value, 0);
      const averageRating = scopedRatings.length > 0 ? Number((ratingSum / scopedRatings.length).toFixed(2)) : 0;

      const ALLOWED_BUCKETS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
      const bucketMap = new Map<number, number>(ALLOWED_BUCKETS.map((v) => [v, 0]));
      for (const r of scopedRatings) {
        bucketMap.set(r.value, (bucketMap.get(r.value) || 0) + 1);
      }
      const ratingHistogram = ALLOWED_BUCKETS.map((value) => ({
        value,
        count: bucketMap.get(value) || 0,
      }));

      const monthlyYear = parsedYear ?? availableYears[0] ?? new Date().getUTCFullYear();
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const monthCounts = new Array<number>(12).fill(0);
      for (const entry of diaryEntries) {
        const dt = new Date(entry.listenedAt);
        if (dt.getUTCFullYear() === monthlyYear) {
          monthCounts[dt.getUTCMonth()] += 1;
        }
      }
      const monthlyLogs = monthNames.map((label, idx) => ({
        month: label,
        count: monthCounts[idx],
      }));

      const decadeCounts = new Map<string, number>();
      const genreStats = new Map<string, { label: string; count: number; ratingSum: number; ratingCount: number }>();
      const artistStats = new Map<string, { artist: any; releaseIds: Set<string>; logCount: number; ratingSum: number; ratingCount: number }>();

      for (const [releaseId, release] of distinctReleaseMap.entries()) {
        if (release.releaseDate) {
          const yr = new Date(release.releaseDate).getUTCFullYear();
          const decade = `${Math.floor(yr / 10) * 10}s`;
          decadeCounts.set(decade, (decadeCounts.get(decade) || 0) + 1);
        }

        const userVal = ratingByReleaseId.get(releaseId);
        const rawGenres: string[] = [
          ...(Array.isArray(release.genres) ? release.genres : []),
          ...(Array.isArray(release.artist?.spotifyGenres) ? release.artist.spotifyGenres : []),
        ];
        const uniqueGenres = new Map<string, string>();
        for (const g of rawGenres) {
          const clean = String(g || '').trim();
          if (clean && !uniqueGenres.has(clean.toLowerCase())) {
            uniqueGenres.set(clean.toLowerCase(), clean);
          }
        }
        for (const [key, label] of uniqueGenres.entries()) {
          const prev = genreStats.get(key) || { label, count: 0, ratingSum: 0, ratingCount: 0 };
          prev.count += 1;
          if (typeof userVal === 'number') {
            prev.ratingSum += userVal;
            prev.ratingCount += 1;
          }
          genreStats.set(key, prev);
        }

        const primaryArtist = release.artistCredits?.[0]?.artist || release.artist;
        if (primaryArtist) {
          const prev = artistStats.get(primaryArtist.id) || {
            artist: serializeArtistSummary(primaryArtist),
            releaseIds: new Set<string>(),
            logCount: 0,
            ratingSum: 0,
            ratingCount: 0,
          };
          prev.releaseIds.add(releaseId);
          if (typeof userVal === 'number') {
            prev.ratingSum += userVal;
            prev.ratingCount += 1;
          }
          artistStats.set(primaryArtist.id, prev);
        }
      }

      for (const entry of scopedDiary) {
        const primaryArtist = entry.release?.artistCredits?.[0]?.artist || entry.release?.artist;
        if (primaryArtist && artistStats.has(primaryArtist.id)) {
          artistStats.get(primaryArtist.id)!.logCount += 1;
        }
      }

      const decades = Array.from(decadeCounts.entries())
        .map(([decade, count]) => ({ decade, count }))
        .sort((a, b) => b.decade.localeCompare(a.decade));

      const topGenres = Array.from(genreStats.values())
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
        .slice(0, 10)
        .map((item) => ({
          genre: item.label,
          count: item.count,
          averageRating: item.ratingCount > 0 ? Number((item.ratingSum / item.ratingCount).toFixed(2)) : null,
        }));

      const topArtists = Array.from(artistStats.values())
        .map((item) => ({
          artist: item.artist,
          releaseCount: item.releaseIds.size,
          logCount: item.logCount,
          averageRating: item.ratingCount > 0 ? Number((item.ratingSum / item.ratingCount).toFixed(2)) : null,
        }))
        .sort((a, b) => b.releaseCount - a.releaseCount || b.logCount - a.logCount)
        .slice(0, 8);

      const tagCounts = new Map<string, number>();
      for (const item of [...scopedDiary, ...scopedReviews, ...scopedLists]) {
        for (const tag of item.tags || []) {
          const clean = String(tag || '').trim().toLowerCase();
          if (clean) {
            tagCounts.set(clean, (tagCounts.get(clean) || 0) + 1);
          }
        }
      }
      const topTags = Array.from(tagCounts.entries())
        .map(([tag, count]) => ({ tag, count }))
        .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
        .slice(0, 16);

      const highestRated = scopedRatings.slice(0, 8).map((r) => ({
        ...serializeReleaseSummary(r.release),
        userRating: { id: r.id, value: r.value },
      }));

      res.setHeader('Cache-Control', isSelf ? 'private, no-store' : 'public, max-age=30, stale-while-revalidate=60');
      res.json({
        success: true,
        data: {
          user: serializeUserSummary(user),
          selectedYear: parsedYear,
          availableYears,
          monthlyYear,
          totals: {
            listenedReleases: distinctReleaseMap.size,
            diaryLogs: scopedDiary.length,
            reviews: scopedReviews.length,
            ratings: scopedRatings.length,
            likedReleases: scopedLikes.length,
            lists: scopedLists.length,
            relistens: scopedDiary.filter((d) => d.relisten).length,
            averageRating,
          },
          ratingHistogram,
          monthlyLogs,
          decades,
          topGenres,
          topArtists,
          topTags,
          highestRated,
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

export const userController = new UserController();
