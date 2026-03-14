/**
 * 🔢 Calculator Tool — 计算器
 * 
 * 安全执行数学表达式，支持基本运算和常用函数
 * 
 * 场景: "算一下XX"、"XX等于多少"、"帮我换算XX"
 */

import type { Tool, ToolResult, ToolContext } from '../types';

export const CalculatorTool: Tool = {
  name: 'calculator',
  description: '执行数学计算，支持加减乘除、幂运算、三角函数、单位换算。用于精确计算而非估算。',
  category: 'knowledge',
  parameters: {
    type: 'object',
    properties: {
      expression: {
        type: 'string',
        description: '数学表达式（如 "2+3*4"、"sqrt(144)"、"100 USD to CNY"）',
      },
      description: {
        type: 'string',
        description: '计算描述（帮助理解上下文）',
      },
    },
    required: ['expression'],
  },

  execute: async (params: Record<string, any>, _context: ToolContext): Promise<ToolResult> => {
    const expression = params.expression as string;
    const description = params.description || '';

    console.log(`[Calculator] 🔢 计算: ${expression}`);

    try {
      // 检查是否是单位换算
      const conversionResult = tryUnitConversion(expression);
      if (conversionResult) {
        return {
          success: true,
          data: conversionResult,
          summary: `${conversionResult.expression} = ${conversionResult.result} ${conversionResult.unit}`,
        };
      }

      // 安全计算数学表达式
      const result = safeEval(expression);
      
      return {
        success: true,
        data: {
          expression,
          result,
          description,
        },
        summary: `${expression} = ${result}${description ? ` (${description})` : ''}`,
      };
    } catch (err: any) {
      return {
        success: false,
        data: { expression, error: err.message },
        summary: `计算"${expression}"时出错: ${err.message}`,
      };
    }
  },
};

/**
 * 安全的数学表达式求值
 */
function safeEval(expr: string): number | string {
  // 清理和标准化
  let cleaned = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\^/g, '**')
    .replace(/π/g, String(Math.PI))
    .replace(/pi/gi, String(Math.PI))
    .replace(/e(?![a-z])/gi, String(Math.E))
    .trim();

  // 替换数学函数
  cleaned = cleaned
    .replace(/sqrt\(/gi, 'Math.sqrt(')
    .replace(/sin\(/gi, 'Math.sin(')
    .replace(/cos\(/gi, 'Math.cos(')
    .replace(/tan\(/gi, 'Math.tan(')
    .replace(/log\(/gi, 'Math.log10(')
    .replace(/ln\(/gi, 'Math.log(')
    .replace(/abs\(/gi, 'Math.abs(')
    .replace(/ceil\(/gi, 'Math.ceil(')
    .replace(/floor\(/gi, 'Math.floor(')
    .replace(/round\(/gi, 'Math.round(')
    .replace(/pow\(/gi, 'Math.pow(')
    .replace(/max\(/gi, 'Math.max(')
    .replace(/min\(/gi, 'Math.min(');

  // 安全性检查：只允许数字、运算符和 Math 函数
  const safePattern = /^[\d\s+\-*/.()%,Math.sqrtsincoanlgbceiflourpwmx]+$/;
  if (!safePattern.test(cleaned)) {
    throw new Error('表达式包含不安全字符');
  }

  // 执行计算
  const fn = new Function(`"use strict"; return (${cleaned})`);
  const result = fn();

  if (typeof result !== 'number' || !isFinite(result)) {
    throw new Error('计算结果无效');
  }

  // 格式化输出
  if (Number.isInteger(result)) {
    return result;
  }
  return Number(result.toFixed(10));
}

/**
 * 尝试单位换算
 */
function tryUnitConversion(expr: string): {
  expression: string;
  result: number;
  unit: string;
} | null {
  const lower = expr.toLowerCase();

  // 温度换算
  const celsiusMatch = lower.match(/(\d+\.?\d*)\s*[°]?c\s*(to|转|→)\s*[°]?f/i);
  if (celsiusMatch) {
    const c = parseFloat(celsiusMatch[1]);
    return { expression: `${c}°C → °F`, result: Number((c * 9/5 + 32).toFixed(1)), unit: '°F' };
  }

  const fahrenheitMatch = lower.match(/(\d+\.?\d*)\s*[°]?f\s*(to|转|→)\s*[°]?c/i);
  if (fahrenheitMatch) {
    const f = parseFloat(fahrenheitMatch[1]);
    return { expression: `${f}°F → °C`, result: Number(((f - 32) * 5/9).toFixed(1)), unit: '°C' };
  }

  // 距离换算
  const kmToMile = lower.match(/(\d+\.?\d*)\s*(km|公里)\s*(to|转|→)\s*(mi|英里|mile)/);
  if (kmToMile) {
    const km = parseFloat(kmToMile[1]);
    return { expression: `${km}km → mi`, result: Number((km * 0.621371).toFixed(2)), unit: 'miles' };
  }

  const mileToKm = lower.match(/(\d+\.?\d*)\s*(mi|英里|mile)\s*(to|转|→)\s*(km|公里)/);
  if (mileToKm) {
    const mi = parseFloat(mileToKm[1]);
    return { expression: `${mi}mi → km`, result: Number((mi * 1.60934).toFixed(2)), unit: 'km' };
  }

  return null;
}
