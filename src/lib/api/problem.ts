import { t } from '../i18n/index.svelte';

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  request_id?: string;
  retry_after?: number;
  reset_required?: boolean;
  min_available_change_id?: number;
  latest_change_id?: number;
  error?: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly type: string | null;
  readonly requestId: string | null;
  readonly retryAfter: number | null;
  readonly resetRequired: boolean;
  readonly minAvailableChangeId: number | null;

  constructor(
    message: string,
    opts: {
      status: number;
      type?: string | null;
      requestId?: string | null;
      retryAfter?: number | null;
      resetRequired?: boolean;
      minAvailableChangeId?: number | null;
    }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = opts.status;
    this.type = opts.type ?? null;
    this.requestId = opts.requestId ?? null;
    this.retryAfter = opts.retryAfter ?? null;
    this.resetRequired = opts.resetRequired ?? false;
    this.minAvailableChangeId = opts.minAvailableChangeId ?? null;
  }
}

export async function parseApiError(res: Response): Promise<ApiError> {
  const headerReqId = res.headers.get('X-Request-ID');
  const headerRetry = res.headers.get('Retry-After');
  const headerReset = res.headers.get('X-Sync-Reset-Required') === 'true';

  let type: string | null = null;
  let requestId: string | null = headerReqId;
  let retryAfter: number | null = null;
  if (headerRetry) {
    const parsed = Number(headerRetry);
    if (Number.isFinite(parsed) && parsed > 0) retryAfter = Math.ceil(parsed);
  }
  let resetRequired = headerReset || res.status === 410;
  let minAvailableChangeId: number | null = null;
  let message = `HTTP error ${res.status}`;

  const rawText = await res.text().catch(() => '');
  if (rawText) {
    try {
      const json = JSON.parse(rawText) as ProblemDetails;
      if (typeof json.type === 'string' && json.type.trim()) type = json.type.trim();
      if (typeof json.request_id === 'string' && json.request_id.trim()) {
        requestId = json.request_id.trim();
      }
      if (typeof json.retry_after === 'number' && json.retry_after > 0) {
        retryAfter = Math.ceil(json.retry_after);
      }
      if (json.reset_required === true || type === 'sync-reset-required') {
        resetRequired = true;
      }
      if (
        typeof json.min_available_change_id === 'number' &&
        Number.isFinite(json.min_available_change_id)
      ) {
        minAvailableChangeId = json.min_available_change_id;
      }
      if (typeof json.detail === 'string' && json.detail.trim()) {
        message = json.detail.trim();
      } else if (typeof json.error === 'string' && json.error.trim()) {
        message = json.error.trim();
      } else if (typeof json.title === 'string' && json.title.trim()) {
        message = json.title.trim();
      }
    } catch {
      message = rawText.trim();
    }
  }

  if (requestId && res.status >= 500) {
    console.error(`[API ${res.status}] ${message} (X-Request-ID: ${requestId})`);
  }

  return new ApiError(message, {
    status: res.status,
    type,
    requestId,
    retryAfter,
    resetRequired,
    minAvailableChangeId,
  });
}

export function formatApiError(err: unknown): string {
  if (!(err instanceof ApiError)) {
    return err instanceof Error ? err.message : String(err);
  }

  let msg: string;
  switch (err.type) {
    case 'rate-limited':
      msg =
        err.retryAfter !== null
          ? t('api.rateLimitedWait', { seconds: err.retryAfter })
          : t('api.rateLimited');
      break;
    case 'auth-required':
      msg = t('api.authRequired');
      break;
    case 'auth-invalid':
      msg = t('api.authInvalid');
      break;
    case 'forbidden':
      msg = t('api.forbidden');
      break;
    case 'user-disabled':
      msg = t('api.userDisabled');
      break;
    case 'cannot-demote-last-admin':
      msg = t('api.cannotDemoteLastAdmin');
      break;
    case 'sync-reset-required':
      msg = t('sync.resetRequired');
      break;
    default:
      msg =
        err.status === 429 && err.retryAfter !== null
          ? t('api.rateLimitedWait', { seconds: err.retryAfter })
          : err.message;
  }

  if (err.requestId && err.status >= 500) {
    msg = `${msg} [id: ${err.requestId.slice(0, 8)}]`;
  }
  return msg;
}
