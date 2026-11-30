import { DurableObject } from "cloudflare:workers";

export class Room extends DurableObject<Env> {

	constructor(ctx: DurableObjectState, env: Env)
	{
		super(ctx, env);

		 this.ctx.storage.sql.exec(`
			CREATE TABLE IF NOT EXISTS messages(
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				author TEXT NOT NULL,
				content TEXT NOT NULL,
				created_at INTEGER NOT NULL
			 )
			`);
	}

	async saveMessage(author: string,content: string)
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
				//create a unique id for the seasson
				const id = env.ROOMS.newUniqueId();

				//Convert to string
				const room_id = id.toString();

				//Joins the id and the  room to create the the url
				const url_path = url.origin.concat(`/rooms/${room_id}`);
					
				//Agora o cliente sabe qual e o id da sala e como aceder a ela
				return Response.json({id: room_id ,url: url_path },{status: 201});
			}

		//["", "rooms", "abc123", "messages"]
		const parts = url.pathname.split("/");
		if(parts[1] === "rooms" && parts[3] === "messages" && request.method === 'POST'&& parts.length === 4)
		{
			console.log("aaaaaaaa");
			let id;
			try
			{
				id = env.ROOMS.idFromString(parts[2]);
			}
			catch
			{
				return new Response("invalid id",{status: 400});
			}
			const stub = env.ROOMS.get(id);
			//Tenho de guardar os valores que vem do body do pedido
			//A usar o stubheaders
			const dados = await request.json();
			console.log(request.headers.get("author"));
			//console.log(dados.sp);  
			//const saveMessage = await stub.saveMessage(request.body);

		}
		return new Response("Not Found",{status: 404});
	},
} satisfies ExportedHandler<Env>;
