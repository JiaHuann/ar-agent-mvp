/**
 * 🌤️ Weather Query Tool — 天气查询
 * 
 * 使用 wttr.in API (免费，无需 API Key)
 * 
 * 场景: "今天天气怎么样"、"明天会下雨吗"、"深圳天气"
 */

import type { Tool, ToolResult, ToolContext } from '../types';

export const WeatherQueryTool: Tool = {
  name: 'weather_query',
  description: '查询指定城市的实时天气、未来3天预报、温度、湿度、风力等。如果用户没指定城市，根据GPS位置自动查询。',
  category: 'knowledge',
  parameters: {
    type: 'object',
    properties: {
      city: {
        type: 'string',
        description: '城市名（中文或英文，如"深圳"、"Beijing"）。不填则根据GPS自动定位',
      },
      detail: {
        type: 'string',
        description: '查询详细程度',
        enum: ['brief', 'full', 'forecast'],
      },
    },
    required: [],
  },

  execute: async (params: Record<string, any>, context: ToolContext): Promise<ToolResult> => {
    let city = params.city as string;
    const detail = (params.detail as string) || 'brief';

    // 没指定城市则从 GPS 推断
    if (!city) {
      const location = context.physicalContext?.location;
      if (location?.address) {
        // 从地址中提取城市名
        city = extractCityFromAddress(location.address);
      }
      if (!city) {
        city = '深圳'; // 默认
      }
    }

    console.log(`[WeatherQuery] 🌤️ 查询天气: ${city} (${detail})`);

    try {
      const weather = await fetchWeather(city, detail);
      
      if (weather) {
        return {
          success: true,
          data: weather,
          summary: formatWeatherSummary(city, weather),
        };
      }

      // 保底
      return {
        success: true,
        data: { city, error: '天气服务暂时不可用' },
        summary: `无法获取${city}的天气信息，天气服务暂时不可用，请稍后再试`,
      };
    } catch (err: any) {
      console.error('[WeatherQuery] ❌ 查询失败:', err);
      return {
        success: false,
        data: { city, error: err.message },
        summary: `查询${city}天气失败: ${err.message}`,
      };
    }
  },
};

/**
 * 使用 wttr.in API 获取天气
 */
async function fetchWeather(city: string, detail: string): Promise<WeatherData | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    // wttr.in 支持中文城市名和 JSON 格式
    const url = `https://wttr.in/${encodeURIComponent(city)}?format=j1&lang=zh`;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'Accept': 'application/json' },
    });
    clearTimeout(timeoutId);

    if (!response.ok) return null;

    const data = await response.json();
    
    if (!data.current_condition?.[0]) return null;

    const current = data.current_condition[0];
    const result: WeatherData = {
      city,
      current: {
        temp: `${current.temp_C}°C`,
        feelsLike: `${current.FeelsLikeC}°C`,
        description: current.lang_zh?.[0]?.value || current.weatherDesc?.[0]?.value || '未知',
        humidity: `${current.humidity}%`,
        wind: `${current.winddir16Point} ${current.windspeedKmph}km/h`,
        visibility: `${current.visibility}km`,
        uvIndex: current.uvIndex,
        pressure: `${current.pressure}hPa`,
      },
    };

    // 预报数据
    if ((detail === 'full' || detail === 'forecast') && data.weather) {
      result.forecast = data.weather.slice(0, 3).map((day: any) => ({
        date: day.date,
        maxTemp: `${day.maxtempC}°C`,
        minTemp: `${day.mintempC}°C`,
        description: day.hourly?.[4]?.lang_zh?.[0]?.value || day.hourly?.[4]?.weatherDesc?.[0]?.value || '',
        sunrise: day.astronomy?.[0]?.sunrise || '',
        sunset: day.astronomy?.[0]?.sunset || '',
      }));
    }

    return result;
  } catch (err) {
    console.error('[WeatherQuery] wttr.in 请求失败:', err);
    return null;
  }
}

/**
 * 从地址字符串提取城市名
 */
function extractCityFromAddress(address: string): string {
  // 尝试匹配"XX市"
  const match = address.match(/(\S+市)/);
  if (match) return match[1];
  
  // 尝试匹配省份后的城市
  const match2 = address.match(/省(\S+)/);
  if (match2) return match2[1];
  
  return '';
}

/**
 * 格式化天气摘要
 */
function formatWeatherSummary(city: string, weather: WeatherData): string {
  const c = weather.current;
  let summary = `${city}天气: ${c.description}, ${c.temp}(体感${c.feelsLike}), 湿度${c.humidity}, ${c.wind}`;
  
  if (weather.forecast && weather.forecast.length > 0) {
    summary += '\n未来预报:';
    for (const f of weather.forecast) {
      summary += `\n• ${f.date}: ${f.description}, ${f.minTemp}~${f.maxTemp}`;
    }
  }

  return summary;
}

interface WeatherData {
  city: string;
  current: {
    temp: string;
    feelsLike: string;
    description: string;
    humidity: string;
    wind: string;
    visibility: string;
    uvIndex: string;
    pressure: string;
  };
  forecast?: Array<{
    date: string;
    maxTemp: string;
    minTemp: string;
    description: string;
    sunrise: string;
    sunset: string;
  }>;
}
