const backend = (process.env.API_INTERNAL_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
export default {
  poweredByHeader: false,
  async rewrites() {
    return [{source:"/api/:path*",destination:backend+"/api/:path*"},{source:"/uploads/:path*",destination:backend+"/uploads/:path*"}]
  },
  async headers() {
    return [{source:"/:path*",headers:[{key:"X-Content-Type-Options",value:"nosniff"},{key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},{key:"X-Frame-Options",value:"DENY"}]}]
  }
}
