import { queryClient } from '#/lib/query-client'

/** Invalidate all feed/post-related queries after mutations that change counts or membership. */
export function clearPostCache() {
  void queryClient.invalidateQueries({ queryKey: ['feed'] })
  void queryClient.invalidateQueries({ queryKey: ['post'] })
  void queryClient.invalidateQueries({ queryKey: ['my-posts'] })
  void queryClient.invalidateQueries({ queryKey: ['bookmarks'] })
}
