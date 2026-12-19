import { relations } from 'drizzle-orm'
import { account, session, user, verification } from './auth'
import { posts } from './posts'
import { media } from './media'
import { categories, postCategories } from './categories'
import { tags, postTags } from './tags'
import { votes } from './votes'
import { comments } from './comments'
import { bookmarks } from './bookmarks'
import { follows } from './follows'
import { reports } from './reports'
import { notifications } from './notifications'
import { viewEvents } from './views'
import { externalSources } from './external-sources'
import { moderationLogs } from './moderation-logs'
import { templates } from './templates'
import { favorites } from './favorites'
import { generatedMemes } from './generated-memes'
import { templateViews } from './template-views'

export * from './auth'
export * from './users'
export * from './posts'
export * from './media'
export * from './categories'
export * from './tags'
export * from './votes'
export * from './comments'
export * from './bookmarks'
export * from './follows'
export * from './reports'
export * from './notifications'
export * from './views'
export * from './external-sources'
export * from './moderation-logs'
export * from './templates'
export * from './favorites'
export * from './generated-memes'
export * from './template-views'

// ---------------------------------------------------------------------------
// Relations (single source of truth for relational queries via db.query.*)
// ---------------------------------------------------------------------------

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  posts: many(posts, { relationName: 'authorPosts' }),
  votes: many(votes),
  comments: many(comments),
  bookmarks: many(bookmarks),
  followingFollows: many(follows, { relationName: 'followerFollows' }),
  followerFollows: many(follows, { relationName: 'followingFollows' }),
  reports: many(reports, { relationName: 'reporterReports' }),
  receivedNotifications: many(notifications, { relationName: 'notificationRecipient' }),
  sentNotifications: many(notifications, { relationName: 'notificationActor' }),
  viewEvents: many(viewEvents),
  moderationLogs: many(moderationLogs, { relationName: 'moderationActor' }),
  favorites: many(favorites),
  generatedMemes: many(generatedMemes),
}))

export const postsRelations = relations(posts, ({ one, many }) => ({
  author: one(user, {
    fields: [posts.authorId],
    references: [user.id],
    relationName: 'authorPosts',
  }),
  media: one(media),
  categories: many(postCategories),
  tags: many(postTags),
  votes: many(votes),
  comments: many(comments),
  bookmarks: many(bookmarks),
  reports: many(reports),
  notifications: many(notifications),
  viewEvents: many(viewEvents),
  externalSource: one(externalSources),
}))

export const mediaRelations = relations(media, ({ one }) => ({
  post: one(posts, { fields: [media.postId], references: [posts.id] }),
}))

export const categoriesRelations = relations(categories, ({ many }) => ({
  posts: many(postCategories),
  templates: many(templates),
}))

export const postCategoriesRelations = relations(postCategories, ({ one }) => ({
  post: one(posts, { fields: [postCategories.postId], references: [posts.id] }),
  category: one(categories, { fields: [postCategories.categoryId], references: [categories.id] }),
}))

export const tagsRelations = relations(tags, ({ many }) => ({
  posts: many(postTags),
}))

export const postTagsRelations = relations(postTags, ({ one }) => ({
  post: one(posts, { fields: [postTags.postId], references: [posts.id] }),
  tag: one(tags, { fields: [postTags.tagId], references: [tags.id] }),
}))

export const votesRelations = relations(votes, ({ one }) => ({
  user: one(user, { fields: [votes.userId], references: [user.id] }),
  post: one(posts, { fields: [votes.postId], references: [posts.id] }),
}))

export const commentsRelations = relations(comments, ({ one, many }) => ({
  post: one(posts, { fields: [comments.postId], references: [posts.id] }),
  author: one(user, { fields: [comments.authorId], references: [user.id] }),
  parent: one(comments, {
    fields: [comments.parentId],
    references: [comments.id],
    relationName: 'commentReplies',
  }),
  replies: many(comments, { relationName: 'commentReplies' }),
  reports: many(reports),
}))

export const bookmarksRelations = relations(bookmarks, ({ one }) => ({
  user: one(user, { fields: [bookmarks.userId], references: [user.id] }),
  post: one(posts, { fields: [bookmarks.postId], references: [posts.id] }),
}))

export const followsRelations = relations(follows, ({ one }) => ({
  follower: one(user, {
    fields: [follows.followerId],
    references: [user.id],
    relationName: 'followerFollows',
  }),
  following: one(user, {
    fields: [follows.followingId],
    references: [user.id],
    relationName: 'followingFollows',
  }),
}))

export const reportsRelations = relations(reports, ({ one }) => ({
  reporter: one(user, {
    fields: [reports.reporterId],
    references: [user.id],
    relationName: 'reporterReports',
  }),
  post: one(posts, { fields: [reports.postId], references: [posts.id] }),
  comment: one(comments, { fields: [reports.commentId], references: [comments.id] }),
}))

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(user, {
    fields: [notifications.userId],
    references: [user.id],
    relationName: 'notificationRecipient',
  }),
  actor: one(user, {
    fields: [notifications.actorId],
    references: [user.id],
    relationName: 'notificationActor',
  }),
  post: one(posts, { fields: [notifications.postId], references: [posts.id] }),
}))

export const viewEventsRelations = relations(viewEvents, ({ one }) => ({
  post: one(posts, { fields: [viewEvents.postId], references: [posts.id] }),
  user: one(user, { fields: [viewEvents.userId], references: [user.id] }),
}))

export const externalSourcesRelations = relations(externalSources, ({ one }) => ({
  post: one(posts, { fields: [externalSources.postId], references: [posts.id] }),
}))

export const moderationLogsRelations = relations(moderationLogs, ({ one }) => ({
  actor: one(user, {
    fields: [moderationLogs.actorId],
    references: [user.id],
    relationName: 'moderationActor',
  }),
}))

export const templatesRelations = relations(templates, ({ one, many }) => ({
  category: one(categories, { fields: [templates.categoryId], references: [categories.id] }),
  favorites: many(favorites),
  generatedMemes: many(generatedMemes),
  views: many(templateViews),
}))

export const favoritesRelations = relations(favorites, ({ one }) => ({
  user: one(user, { fields: [favorites.userId], references: [user.id] }),
  template: one(templates, { fields: [favorites.templateId], references: [templates.id] }),
}))

export const generatedMemesRelations = relations(generatedMemes, ({ one }) => ({
  user: one(user, { fields: [generatedMemes.userId], references: [user.id] }),
  template: one(templates, { fields: [generatedMemes.templateId], references: [templates.id] }),
}))

export const templateViewsRelations = relations(templateViews, ({ one }) => ({
  template: one(templates, { fields: [templateViews.templateId], references: [templates.id] }),
}))

export { verification }
