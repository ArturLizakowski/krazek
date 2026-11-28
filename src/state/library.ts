import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { getOwnedCounts } from '../db/repo'

export interface LibraryStatus {
  owned: Map<number, number>
  wished: Set<number>
}

/** Which releases are owned (with copy counts) or wished — for badges in result lists. */
export function useLibraryStatus(): LibraryStatus | undefined {
  return useLiveQuery(async () => {
    const [owned, wishlist] = await Promise.all([getOwnedCounts(), db.wishlist.toArray()])
    return { owned, wished: new Set(wishlist.map((w) => w.discogsId)) }
  })
}
