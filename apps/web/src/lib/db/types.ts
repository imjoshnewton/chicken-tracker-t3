import type { db } from "./index";

/** The handle Drizzle passes to a `db.transaction` callback. */
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** A repository function runs on the pool or inside a transaction. */
export type DBOrTx = typeof db | Tx;
