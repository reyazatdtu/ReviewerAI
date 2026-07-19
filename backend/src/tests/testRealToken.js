import dotenv from 'dotenv';
dotenv.config();

const token = process.argv[2];

if (!token) {
  console.log("❌ Please provide a token to test.");
  console.log("Usage: node src/tests/testRealToken.js <YOUR_GITHUB_TOKEN>");
  process.exit(1);
}

async function testToken() {
  console.log(`🔍 Testing token (${token.slice(0, 8)}...) against live GitHub API endpoints...\n`);

  // 1. Test GET /user
  try {
    const userRes = await fetch('https://api.github.com/user', {
      headers: {
        'Authorization': `Bearer ${token}`,
        'User-Agent': 'ReviewerAI-Test',
        'Accept': 'application/vnd.github+json'
      }
    });
    console.log("1️⃣ GET https://api.github.com/user");
    console.log("   Status:", userRes.status, userRes.statusText);
    const userBody = await userRes.text();
    console.log("   Body:", userBody.slice(0, 250));
  } catch (err) {
    console.error("   Failed to call /user:", err.message);
  }

  // 2. Test GET /user/installations
  try {
    const instRes = await fetch('https://api.github.com/user/installations', {
      headers: {
        'Authorization': `Bearer ${token}`,
        'User-Agent': 'ReviewerAI-Test',
        'Accept': 'application/vnd.github+json'
      }
    });
    console.log("\n2️⃣ GET https://api.github.com/user/installations");
    console.log("   Status:", instRes.status, instRes.statusText);
    const instBody = await instRes.text();
    console.log("   Body:", instBody);
  } catch (err) {
    console.error("   Failed to call /user/installations:", err.message);
  }
}

testToken();
