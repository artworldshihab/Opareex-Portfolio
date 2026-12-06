// ... আগের কোডের শেষে এই পার্টটুকু বদলাও
  const rawText = result?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  
  // JSON ছাড়া অন্য কিছু থাকলে সেটা সরিয়ে ফেলার স্মার্ট ফিল্টার
  const cleanJson = rawText.replace(/```json/g, '').replace(/```/g, '').trim();

  try {
    const parsed = JSON.parse(cleanJson);
    return res.status(200).json({
      model: usedModel,
      reply: parsed.reply || 'Configuration updated.',
      patch: parsed.patch || null
    });
  } catch (e) {
    return res.status(200).json({
      model: usedModel,
      reply: "AI generated a non-JSON response. Patch failed.",
      patch: null,
      debug: rawText
    });
  }
};
