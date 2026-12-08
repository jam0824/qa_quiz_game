// Worker の入口。workerd は入口のファイルから処理の入口（fetch など）以外を export すると起動しないので、中身は app.ts に置く
import { handle, type Env } from './app';

export default {
  fetch: (req: Request, env: Env, ctx: ExecutionContext) => handle(req, env, ctx, Date.now()),
} satisfies ExportedHandler<Env>;
