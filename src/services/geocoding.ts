export async function geocode(query: string, lang: string = 'en') {
  try {
    const acceptLang = lang === 'zh' ? 'zh-CN,zh;q=0.9' : 'en-US,en;q=0.9';
    const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}`, {
      headers: {
        'Accept-Language': acceptLang,
      }
    });
    const data = await response.json();
    if (data && data.length > 0) {
      return {
        lat: parseFloat(data[0].lat),
        lon: parseFloat(data[0].lon),
        displayName: data[0].display_name,
      };
    }
    return null;
  } catch (error) {
    console.error("Geocoding error:", error);
    return null;
  }
}
