/**
 * 扩展的航线加载器
 * 支持加载预设航线和自定义航线
 */

import { loadCustomRouteManifest, loadCustomRouteFile, CUSTOM_AIRPORT_CODE } from './CustomRouteManager';

/**
 * 加载机场航线清单（包括自定义航线）
 * @param {string} airportCode - 机场代码
 * @returns {Promise<Array>} 航线清单
 */
export async function loadAirportPrograms(airportCode) {
    try {
        console.log('加载航线清单，机场代码:', airportCode);
        if (airportCode === CUSTOM_AIRPORT_CODE) {
            // 加载自定义航线清单
            console.log('检测到自定义航线请求');
            const result = await loadCustomRouteManifest();
            console.log('自定义航线清单加载结果:', result);
            return result;
        } else {
            // 加载预设机场航线清单
            const response = await fetch(`/data/airports/${airportCode}/manifest.json`);
            if (!response.ok) {
                throw new Error(`无法加载机场 ${airportCode} 的航线清单`);
            }
            return await response.json();
        }
    } catch (error) {
        console.error('加载航线清单失败:', error);
        throw error;
    }
}

/**
 * 加载具体的航线文件
 * @param {string} airportCode - 机场代码
 * @param {string} routeName - 航线名称
 * @returns {Promise<Array>} 航路点数组
 */
export async function loadFlightRoute(airportCode, routeName) {
    try {
        if (airportCode === CUSTOM_AIRPORT_CODE) {
            // 加载自定义航线文件
            return await loadCustomRouteFile(routeName);
        } else {
            // 加载预设航线文件
            const response = await fetch(`/data/airports/${airportCode}/route/${routeName}`);
            if (!response.ok) {
                throw new Error(`无法加载航线文件: ${routeName}`);
            }
            
            const csvText = await response.text();
            return parseCSVToRouteData(csvText);
        }
    } catch (error) {
        console.error('加载航线文件失败:', error);
        throw error;
    }
}

/**
 * 解析CSV文本为航线数据
 * @param {string} csvText - CSV文本内容
 * @returns {Array} 航路点数组
 */
function parseCSVToRouteData(csvText) {
    const lines = csvText.trim().split('\n');
    if (lines.length < 2) {
        throw new Error('CSV文件格式无效');
    }

    const headers = lines[0].split(',').map(h => h.trim());
    const waypoints = [];

    for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',').map(v => v.trim());
        if (values.length < headers.length || !values.some(v => v)) {
            continue; // 跳过空行或无效行
        }

        const waypoint = {};
        headers.forEach((header, index) => {
            const value = values[index];
            switch (header.toLowerCase()) {
                case 'num':
                    waypoint.Num = parseInt(value) || 0;
                    break;
                case 'id':
                    waypoint.Id = value;
                    break;
                case 'lat':
                    waypoint.Lat = parseFloat(value);
                    break;
                case 'lon':
                    waypoint.Lon = parseFloat(value);
                    break;
                case 'alt':
                    waypoint.Alt = parseFloat(value) || 0;
                    break;
            }
        });

        // 验证必要字段
        if (!isNaN(waypoint.Lat) && !isNaN(waypoint.Lon)) {
            waypoints.push(waypoint);
        }
    }

    return waypoints;
}

/**
 * 获取所有可用的机场列表（包括自定义）
 * @returns {Promise<Array>} 机场列表
 */
export async function getAvailableAirports() {
    try {
        // 这里应该从配置文件或API获取所有可用机场
        // 现在硬编码一些常用机场，并添加自定义选项
        const airports = [
            { value: 'HKG', label: '香港国际机场 (HKG)' },
            { value: 'PEK', label: '北京首都国际机场 (PEK)' },
            { value: 'PVG', label: '上海浦东国际机场 (PVG)' },
            { value: 'CAN', label: '广州白云国际机场 (CAN)' },
            { value: CUSTOM_AIRPORT_CODE, label: '自定义航线 (CUSTOM)' }
        ];

        return airports;
    } catch (error) {
        console.error('获取机场列表失败:', error);
        return [
            { value: CUSTOM_AIRPORT_CODE, label: '自定义航线 (CUSTOM)' }
        ];
    }
}

/**
 * 检查是否为自定义航线
 * @param {string} airportCode - 机场代码
 * @returns {boolean} 是否为自定义航线
 */
export function isCustomRoute(airportCode) {
    return airportCode === CUSTOM_AIRPORT_CODE;
}

/**
 * 获取航线的显示名称
 * @param {Object} routeInfo - 航线信息
 * @param {string} airportCode - 机场代码
 * @returns {string} 显示名称
 */
export function getRouteDisplayName(routeInfo, airportCode) {
    if (isCustomRoute(airportCode)) {
        return routeInfo.displayName || routeInfo.name || '未命名自定义航线';
    } else {
        return routeInfo.name || '未命名航线';
    }
}

/**
 * 获取航线的详细信息
 * @param {Object} routeInfo - 航线信息
 * @param {string} airportCode - 机场代码
 * @returns {Object} 详细信息
 */
export function getRouteDetails(routeInfo, airportCode) {
    const baseInfo = {
        name: getRouteDisplayName(routeInfo, airportCode),
        fileName: routeInfo.name,
        isCustom: isCustomRoute(airportCode)
    };

    if (isCustomRoute(airportCode)) {
        return {
            ...baseInfo,
            description: routeInfo.description || '',
            createdAt: routeInfo.createdAt,
            waypoints: routeInfo.waypoints || 0,
            distance: routeInfo.distance || 0,
            estimatedTime: routeInfo.estimatedTime || 0
        };
    } else {
        return {
            ...baseInfo,
            description: `预设航线 - ${routeInfo.name}`,
            waypoints: 0, // 预设航线的航路点数量需要加载文件后才能知道
            distance: 0,
            estimatedTime: 0
        };
    }
}

/**
 * 验证航线数据的完整性
 * @param {Array} waypoints - 航路点数组
 * @returns {Object} 验证结果
 */
export function validateRouteData(waypoints) {
    const errors = [];
    
    if (!Array.isArray(waypoints)) {
        errors.push('航路点数据格式错误');
        return { isValid: false, errors };
    }
    
    if (waypoints.length < 2) {
        errors.push('航线至少需要2个航路点');
    }
    
    waypoints.forEach((waypoint, index) => {
        if (typeof waypoint.Lat !== 'number' || isNaN(waypoint.Lat)) {
            errors.push(`航路点${index + 1}的纬度无效`);
        }
        if (typeof waypoint.Lon !== 'number' || isNaN(waypoint.Lon)) {
            errors.push(`航路点${index + 1}的经度无效`);
        }
        if (waypoint.Lat < -90 || waypoint.Lat > 90) {
            errors.push(`航路点${index + 1}的纬度超出范围`);
        }
        if (waypoint.Lon < -180 || waypoint.Lon > 180) {
            errors.push(`航路点${index + 1}的经度超出范围`);
        }
    });
    
    return {
        isValid: errors.length === 0,
        errors
    };
}

export default {
    loadAirportPrograms,
    loadFlightRoute,
    getAvailableAirports,
    isCustomRoute,
    getRouteDisplayName,
    getRouteDetails,
    validateRouteData,
    CUSTOM_AIRPORT_CODE
};
