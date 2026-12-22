import type { Instrumentation } from 'next';
import { logWebError } from '@/lib/log';

/** Every error a page or an action throws on the server. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  await logWebError('crash.server', error, request.path.split('?')[0], { method: request.method, route: context.routePath, type: context.routeType });
};
