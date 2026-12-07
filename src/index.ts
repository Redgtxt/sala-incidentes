import { DurableObject } from "cloudflare:workers";
import { error } from "node:console";


type Dados = {author: string,content: string};

const MAX_AUTHOR = 50;
const MAX_CONTENT = 500;

function eValidMessage(dados: unknown): dados is Dados
{
	if(typeof dados !== "object" || dados === null)
		return false;

	const d = dados as Record<string, unknown>;

	if(typeof d.author !== "string" || d.author.trim() === "" || d.author.length > MAX_AUTHOR)
		return false;

	if(typeof d.content !== "string" || d.content.trim() === "" || d.content.length > MAX_CONTENT)
		return false;

	return true;
}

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

	 async fetch(request: Request) {
		const pair = new WebSocketPair();
		const [client,server] = Object.values(pair);
		this.ctx.acceptWebSocket(server);
		const messages = await this.listMessages();
		server.send(JSON.stringify({type: "history",messages}));
		return new Response(null,{status: 101,webSocket: client});
	 }

	sendError(ws: WebSocket,msg: string)
	 {
		ws.send(JSON.stringify({type: "error",error: msg}));
	 }


	 async webSocketMessage(ws: WebSocket, msg: string | ArrayBuffer)
	 {
		 if(typeof msg !== "string")
			return this.sendError(ws,"Must be a string");
		
		let data;
		try
		{
			data =  JSON.parse(msg);
		}
		catch
		{
			return this.sendError(ws,"Must be a json");
		}

		if(!eValidMessage(data))
			return this.sendError(ws,"Must write the author and a message");

		const saved = await this.saveMessage(data.author,data.content);
		const newMessage = {type: "newMessage", ...saved};
		const payload = JSON.stringify(newMessage);
		for(const broadcast of this.ctx.getWebSockets())
		{
			broadcast.send(payload);
			
		}
	 }

	async saveMessage(author: string,content: string)
	{
		return this.ctx.storage.sql.exec(
			"INSERT INTO messages (author,content,created_at)  VALUES(?,?,?) RETURNING *",
			author,content,Date.now()
		).one();
	}

	async listMessages()
	{
		return this.ctx.storage.sql.exec("SELECT id, author ,content ,created_at FROM messages ORDER BY id").toArray();
	}
}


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
		if(parts[1] === "rooms" && parts.length === 4)
		{
			let id;
			try
			{
				id = env.ROOMS.idFromString(parts[2]);
			}
			catch
			{
				return new Response("invalid id",{status: 400});
			}

			//Pegar o id da sala
			const stub = env.ROOMS.get(id);
			
			if(parts[3] === "messages")
			{
				if(request.method === "POST")
					{	
					//Returna um objeto com a informaçao body
					let dados;
					try
					{
						dados = await request.json<Dados>();
					}
					catch{
						return new Response("Please use a json",{status:400})
					}
		
					if(!eValidMessage(dados))
						return new Response("Must write the author and a message",{status: 400});
					await stub.saveMessage(dados.author,dados.content);
					return new Response("Message Saved",{status: 201});
				}
				else if(request.method === "GET")
				{				
						return Response.json(await stub.listMessages(),{status: 200});
				}
				
				return new Response("Method not allowed.",{status: 405,headers:{ Allow: "GET, POST" } });
			}

			
			if(parts[3] === "ws" && request.method === "GET")
			{
				if(request.headers.get("Upgrade") !== "websocket")
					return new Response("Upgrade Required",{status: 426});

				return await stub.fetch(request);
			}
			
		}
		return new Response("Not Found",{status: 404});
	},
} satisfies ExportedHandler<Env>;
