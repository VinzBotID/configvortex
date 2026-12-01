
export default async function handler(req, res) {
  const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL;
  const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
  const KEY = "vortex_configs";

  if (!REDIS_URL || !REDIS_TOKEN || !ADMIN_PASSWORD) {
    return res.status(500).json({
      success: false,
      message: "Server configuration is incomplete"
    });
  }

  async function redis(command) {
    const response = await fetch(REDIS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${REDIS_TOKEN}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(command)
    });

    const result = await response.json();

    if (!response.ok || result.error) {
      throw new Error("Redis request failed");
    }

    return result.result;
  }

  async function getConfigs() {
    const data = await redis(["GET", KEY]);
    return data ? JSON.parse(data) : [];
  }

  try {
    // GET CONFIG
    if (req.method === "GET") {
      const configs = await getConfigs();

      return res.status(200).json({
        success: true,
        configs
      });
    }

    // CEK METHOD
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");

      return res.status(405).json({
        success: false,
        message: "Method not allowed"
      });
    }

    // CEK PASSWORD ADMIN
    const password = req.headers["x-admin-password"];

    if (password !== ADMIN_PASSWORD) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized"
      });
    }

    const { action, config } = req.body || {};
    let configs = await getConfigs();

    // TAMBAH CONFIG
    if (action === "add") {
      if (!config) {
        return res.status(400).json({
          success: false,
          message: "Config data required"
        });
      }

      const category =
        config.category === "weapon" ? "weapon" : "set";

      const item = {
        id: crypto.randomUUID(),
        category,
        thumbnail: config.thumbnail,
        title: config.title,
        youtube: config.youtube,
        download: config.download
      };

      configs.unshift(item);
    }

    // EDIT CONFIG
    else if (action === "edit") {
      const index = configs.findIndex(
        item => item.id === config?.id
      );

      if (index === -1) {
        return res.status(404).json({
          success: false,
          message: "Config not found"
        });
      }

      configs[index] = {
        ...configs[index],
        category:
          config.category === "weapon" ? "weapon" : "set",
        thumbnail: config.thumbnail,
        title: config.title,
        youtube: config.youtube,
        download: config.download
      };
    }

    // HAPUS CONFIG
    else if (action === "delete") {
      const id = req.body.id;

      const exists = configs.some(
        item => item.id === id
      );

      if (!exists) {
        return res.status(404).json({
          success: false,
          message: "Config not found"
        });
      }

      configs = configs.filter(
        item => item.id !== id
      );
    }

    else {
      return res.status(400).json({
        success: false,
        message: "Invalid action"
      });
    }

    // SIMPAN KE REDIS
    await redis(["SET", KEY, JSON.stringify(configs)]);

    return res.status(200).json({
      success: true,
      configs
    });

  } catch (error) {
    console.error("Config API error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}
