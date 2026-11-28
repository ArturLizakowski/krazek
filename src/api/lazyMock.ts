import type { CoverFormat, SearchParams } from '../../shared/apiTypes'
import type { ApiClient, RequestOptions } from './client'
import type { MockApiClient } from './mock/mockClient'

/** Demo-mode client that loads the mock data only when first used (keeps it out of the main bundle). */
export class LazyMockApiClient implements ApiClient {
  readonly mode = 'mock' as const
  readonly baseUrl = ''
  private client: Promise<MockApiClient> | null = null
  private readonly latencyMs: number

  constructor(latencyMs: number) {
    this.latencyMs = latencyMs
  }

  private load(): Promise<MockApiClient> {
    this.client ??= import('./mock/mockClient').then((m) => new m.MockApiClient({ latencyMs: this.latencyMs }))
    return this.client
  }

  async health(options?: RequestOptions) {
    return (await this.load()).health(options)
  }

  async search(params: SearchParams, options?: RequestOptions) {
    return (await this.load()).search(params, options)
  }

  async getRelease(discogsId: number, options?: RequestOptions & { currency?: string }) {
    return (await this.load()).getRelease(discogsId, options)
  }

  async identify(image: Blob, format: CoverFormat, options?: RequestOptions) {
    return (await this.load()).identify(image, format, options)
  }
}
