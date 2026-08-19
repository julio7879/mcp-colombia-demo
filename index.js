import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

// URL base de la API oficial y pública de Colombia
const API_BASE_URL = "https://api-colombia.com/api/v1";

/**
 * Inicialización del Servidor MCP
 * Se define el nombre del servidor y la versión que identificará al MCP Server ante el cliente (IA).
 */
const server = new Server(
  {
    name: "mcp-colombia-departamentos",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {}, // Indicamos que este servidor expone herramientas (Tools)
    },
  }
);

/**
 * 1. DECLARACIÓN DE HERRAMIENTAS (TOOLS)
 * 
 * En este manejador le notificamos al Modelo de IA qué herramientas tiene disponibles,
 * qué hacen (description) y qué parámetros aceptan (inputSchema en formato JSON Schema).
 */
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "obtener_departamentos",
        description:
          "Obtiene información oficial de los departamentos de Colombia desde la API pública de Colombia. Permite obtener la lista completa de departamentos o consultar/buscar un departamento específico por su nombre.",
        inputSchema: {
          type: "object",
          properties: {
            nombre: {
              type: "string",
              description:
                "Nombre o palabra clave del departamento a consultar (ejemplo: 'Antioquia', 'Norte de Santander', 'Cundinamarca'). Si no se especifica, se retornarán todos los departamentos de Colombia.",
            },
          },
          required: [], // El parámetro 'nombre' es opcional
        },
      },
    ],
  };
});

/**
 * 2. EJECUCIÓN DE LA HERRAMIENTA (CALL TOOL)
 * 
 * Este manejador se activa cuando el modelo de IA decide invocar la herramienta 'obtener_departamentos'.
 * Recibe los argumentos enviados por la IA, realiza la consulta a la API REST de Colombia,
 * procesa los datos y devuelve una respuesta estructurada para el modelo.
 */
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name !== "obtener_departamentos") {
    throw new Error(`La herramienta '${name}' no existe en este servidor MCP.`);
  }

  // Extraemos el parámetro opcional 'nombre'
  const nombreFiltro = args?.nombre ? String(args.nombre).trim() : null;

  try {
    let url = `${API_BASE_URL}/Department`;

    // Si la IA envió un nombre, utilizamos el endpoint de búsqueda por palabra clave
    if (nombreFiltro) {
      url = `${API_BASE_URL}/Department/search/${encodeURIComponent(nombreFiltro)}`;
    }

    // Petición HTTP a la API REST externa
    const response = await fetch(url);

    if (!response.ok) {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: `Error al consultar la API de Colombia (HTTP Status: ${response.status}).`,
          },
        ],
      };
    }

    const data = await response.json();

    // Si la API devuelve null o un array vacío
    if (!data || (Array.isArray(data) && data.length === 0)) {
      return {
        content: [
          {
            type: "text",
            text: `No se encontraron departamentos en Colombia que coincidan con la búsqueda: '${nombreFiltro}'.`,
          },
        ],
      };
    }

    // Normalizar a un array (algunos endpoints devuelven un objeto único o una lista)
    const departamentos = Array.isArray(data) ? data : [data];

    // Mapear solo la información relevante y limpia para no saturar el contexto de la IA
    const resultadoLimpio = departamentos.map((dept) => ({
      id: dept.id,
      nombre: dept.name,
      capital: dept.cityCapital?.name || "No reportada",
      poblacion: dept.population,
      superficie_km2: dept.surface,
      cantidad_municipios: dept.municipalities,
      prefijo_telefonico: dept.phonePrefix,
      descripcion: dept.description,
    }));

    // Retornamos los datos al cliente MCP en formato de texto JSON formateado
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(resultadoLimpio, null, 2),
        },
      ],
    };
  } catch (error) {
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: `Ocurrió una excepción al ejecutar la herramienta MCP: ${error.message}`,
        },
      ],
    };
  }
});

/**
 * 3. ARRANQUE DEL SERVIDOR MCP
 * 
 * Utilizamos StdioServerTransport para que el MCP Client (Claude Desktop, Cursor, VS Code, Inspector)
 * pueda comunicarse con este script a través de la entrada/salida estándar de la consola.
 */
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("🟢 Servidor MCP de Departamentos de Colombia en ejecución (transporte Stdio)...");
}

main().catch((err) => {
  console.error("🔴 Error al iniciar el servidor MCP:", err);
  process.exit(1);
});
