import { DurableObject } from "cloudflare:workers";

type Dados = {author: string,content: string};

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
		return new Response(null,{status: 101,webSocket: client});
	 }

	 async webSocketMessage(ws: WebSocket, msg: string | ArrayBuffer)
	 {
		for(const broadcast of this.ctx.getWebSockets())
			broadcast.send(msg);
	 }

	async saveMessage(author: string,content: string)
	{
		this.ctx.storage.sql.exec(
			"INSERT INTO messages (author,content,created_at)  VALUES(?,?,?)",
			author,content,Date.now()
		);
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
		
					if(!dados)
						return new Response("Must have a body",{status: 400});
		
					if(typeof dados.author !== "string" || dados.author.trim() === "" || typeof dados.content !== "string" || dados.content.trim() === "")
					{
						return new Response("Must write the author and a message",{status: 400});
					}
						await stub.saveMessage(dados.author,dados.content);
						return new Response("Message Saved",{status: 201});
				}
				else if(request.method === "GET")
				{				
						return Response.json(await stub.listMessages(),{status: 200});
				}
				
				return new Response("Method not allowed.",{status: 405,headers:{ Allow: "GET, POST" } });
			}

			/*
				Confirmar que o msg é string. Se não for, mandas o erro só para o ws de quem enviou.
				JSON.parse dentro de try/catch. Se falhar, mandas o erro só para o ws.
				Validar o author/content. Se tiveres tempo, tira primeiro a validação do POST para uma função e reutiliza-a aqui.
				Gravar com saveMessage.
				Fazer o broadcast com JSON.stringify(...).
			*/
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
