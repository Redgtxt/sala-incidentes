import { DurableObject } from "cloudflare:workers";


/**
 * Welcome to Cloudflare Workers! This is your first Durable Objects application.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your Durable Object in action
 * - Run `npm run deploy` to publish your application
 *
 * Bind resources to your worker in `wrangler.jsonc`. After adding bindings, a type definition for the
 * `Env` object can be regenerated with `npm run cf-typegen`.
 *
 * Learn more at https://developers.cloudflare.com/durable-objects
 */

/** A Durable Object's behavior is defined in an exported Javascript class */


export class Room extends DurableObject<Env> {

	constructor(ctx: DurableObjectState, env: Env)
	{
		super(ctx, env);

		//Creating the table
		 this.ctx.storage.sql.exec(`
			CREATE TABLE IF NOT EXISTS messages(
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				author TEXT NOT NULL,
				content TEXT NOT NULL,
				created_at INTEGER NOT NULL
			 )
			`);
	}

	async  saveMessage(author: string,content: string)
	{
		this.ctx.storage.sql.exec(
			"INSERT INTO messages (author,content,created_at)  VALUES(?,?,?)",
			author,content,Date.now()
		);
	}

	async showMessageTable()
	{
		return this.ctx.storage.sql.exec("SELECT id, author ,content ,created_at FROM messages ORDER BY id").toArray();
	}

}

/*
id          INTEGER PRIMARY KEY AUTOINCREMENT
author      TEXT    NOT NULL
content     TEXT    NOT NULL
created_at  INTEGER NOT NULL
*/

//WORKER server https
export default {
	/**
	 * This is the standard fetch handler for a Cloudflare Worker
	 *
	 * @param request - The request submitted to the Worker from the client
	 * @param env - The interface to reference bindings declared in wrangler.jsonc
	 * @param ctx - The execution context of the Worker
	 * @returns The response to be sent back to the client
	 */
	async fetch(request, env, ctx): Promise<Response> 
	{

		//Grab the url from the request
		const url = new URL(request.url);
		
		//Checks for the path and method we are using in this case we want to create a room
		if(url.pathname === "/rooms" && request.method === 'POST')
			{
				//Created id
				const id = env.ROOMS.newUniqueId();
				//Convert to string
				const room_id = id.toString();
				//Joins the id and the  room to the url
				const url_path = url.origin.concat(`/rooms/${room_id}`);
							
				return Response.json({id: room_id ,url: url_path },{status: 201});
				
			}

		return new Response("Not Found",{status: 404});
	},
} satisfies ExportedHandler<Env>;
