export interface AuthorOut {
  id: string
  name: string
  username: string
  image: string | null
  role: string
}

export interface MediaOut {
  id: string
  type: 'IMAGE' | 'GIF' | 'VIDEO'
  url: string
  thumbnailUrl: string | null
  mimeType: string
  width: number | null
  height: number | null
  durationMs: number | null
}

export interface CategoryOut {
  id: string
  name: string
  slug: string
  description: string | null
  icon: string | null
  color: string | null
}

export interface TagOut {
  id: string
  name: string
  slug: string
}

export interface PostOut {
  id: string
  slug: string
  title: string
  description: string | null
  status: string
  upvotes: number
  downvotes: number
  commentCount: number
  shareCount: number
  viewCount: number
  qualifiedViews: number
  trendingScore: number
  hotScore: number
  publishedAt: string | null
  createdAt: string
  updatedAt: string
  author: AuthorOut
  media: MediaOut | null
  categories: CategoryOut[]
  tags: TagOut[]
  userVote: 'UP' | 'DOWN' | null
  bookmarked: boolean
  isFollowingAuthor: boolean
  externalSource: { provider: string; externalId: string; url: string | null; attribution: string | null } | null
}

export interface PageOut<T> {
  items: T[]
  nextCursor: string | null
}

export interface CommentOut {
  id: string
  body: string
  postId: string
  parentId: string | null
  createdAt: string
  author: AuthorOut
  replies: CommentOut[]
  isOwn: boolean
}

export interface CurrentUserOut {
  id: string
  name: string
  email: string
  username: string
  image: string | null
  bio: string | null
  role: 'USER' | 'MODERATOR' | 'ADMIN'
  createdAt: string
}

export interface CreatorOut {
  id: string
  name: string
  username: string
  image: string | null
  bio: string | null
  role: string
  createdAt: string
  postCount: number
  totalUpvotes: number
  followerCount: number
  isFollowing: boolean
}

export interface NotificationOut {
  id: string
  type: string
  message: string | null
  readAt: string | null
  createdAt: string
  actor: AuthorOut | null
  post: { id: string; slug: string; title: string } | null
}
