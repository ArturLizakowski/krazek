import type { CoverFormat, HealthResponse, SearchParams } from '../../shared/apiTypes'
import { DISCOGS_API } from '../discogs/client'
import { DiscogsService } from '../discogs/service'
import type { ApiClient, RequestOptions } from './client'

/**
 * Live client: the browser talks to Discogs (and, for covers, to Claude) directly with the
 * user's own token/key stored in this browser. There is no server of our own.
 */
export class DirectApiClient implements ApiClient {
  readonly mode = 'live' as const
  readonly baseUrl = DISCOGS_API
  private readonly service: DiscogsService

  constructor(options: { discogsToken: string; anthropicKey?: string; fetchImpl?: typeof fetch }) {
    this.service = new DiscogsService(options)
  }

  async health(options?: RequestOptions): Promise<HealthResponse> {
    const identity = await this.service.identity(options?.signal)
    return {
      status: 'ok',
      version: __APP_VERSION__,
      services: { discogs: true, vision: this.service.canIdentify },
      account: identity.username,
    }
  }

  search(params: SearchParams, options?: RequestOptions) {
    return this.service.search(params, options?.signal)
  }

  getRelease(discogsId: number, options?: RequestOptions & { currency?: string }) {
    return this.service.release(discogsId, options?.currency, options?.signal)
  }

  identify(image: Blob, format: CoverFormat, options?: RequestOptions) {
    return this.service.identify(image, format, options?.signal)
  }
}
