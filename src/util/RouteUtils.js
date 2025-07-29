/**
 * 航线工具函数
 * 提供航线数据验证、计算、导入导出等功能
 */

/**
 * 验证坐标有效性
 * @param {number} longitude - 经度
 * @param {number} latitude - 纬度
 * @returns {Object} 验证结果
 */
export function validateCoordinates(longitude, latitude) {
    const errors = [];
    
    if (typeof longitude !== 'number' || isNaN(longitude)) {
        errors.push('经度必须是有效数字');
    } else if (longitude < -180 || longitude > 180) {
        errors.push('经度必须在-180到180之间');
    }
    
    if (typeof latitude !== 'number' || isNaN(latitude)) {
        errors.push('纬度必须是有效数字');
    } else if (latitude < -90 || latitude > 90) {
        errors.push('纬度必须在-90到90之间');
    }
    
    return {
        isValid: errors.length === 0,
        errors
    };
}

/**
 * 验证高度有效性
 * @param {number} altitude - 高度（米）
 * @returns {Object} 验证结果
 */
export function validateAltitude(altitude) {
    const errors = [];
    
    if (typeof altitude !== 'number' || isNaN(altitude)) {
        errors.push('高度必须是有效数字');
    } else if (altitude < 0) {
        errors.push('高度不能为负数');
    } else if (altitude > 50000) {
        errors.push('高度不能超过50000米');
    }
    
    return {
        isValid: errors.length === 0,
        errors
    };
}

/**
 * 验证航路点数据
 * @param {Object} waypoint - 航路点对象
 * @returns {Object} 验证结果
 */
export function validateWaypoint(waypoint) {
    const errors = [];
    
    if (!waypoint || typeof waypoint !== 'object') {
        return {
            isValid: false,
            errors: ['航路点数据格式错误']
        };
    }
    
    // 验证名称
    if (!waypoint.name || typeof waypoint.name !== 'string' || waypoint.name.trim() === '') {
        errors.push('航路点名称不能为空');
    }
    
    // 验证坐标
    const coordValidation = validateCoordinates(waypoint.Lon, waypoint.Lat);
    if (!coordValidation.isValid) {
        errors.push(...coordValidation.errors);
    }
    
    // 验证高度
    const altValidation = validateAltitude(waypoint.Alt || 0);
    if (!altValidation.isValid) {
        errors.push(...altValidation.errors);
    }
    
    return {
        isValid: errors.length === 0,
        errors
    };
}

/**
 * 验证航线数据
 * @param {Object} route - 航线对象
 * @returns {Object} 验证结果
 */
export function validateRoute(route) {
    const errors = [];
    
    if (!route || typeof route !== 'object') {
        return {
            isValid: false,
            errors: ['航线数据格式错误']
        };
    }
    
    // 验证航线名称
    if (!route.name || typeof route.name !== 'string' || route.name.trim() === '') {
        errors.push('航线名称不能为空');
    }
    
    // 验证航路点
    if (!Array.isArray(route.waypoints)) {
        errors.push('航路点数据格式错误');
    } else if (route.waypoints.length < 2) {
        errors.push('航线至少需要2个航路点');
    } else {
        route.waypoints.forEach((waypoint, index) => {
            const waypointValidation = validateWaypoint(waypoint);
            if (!waypointValidation.isValid) {
                errors.push(`航路点${index + 1}: ${waypointValidation.errors.join(', ')}`);
            }
        });
    }
    
    return {
        isValid: errors.length === 0,
        errors
    };
}

/**
 * 计算两点间的距离（使用Haversine公式）
 * @param {Object} point1 - 第一个点 {Lat, Lon}
 * @param {Object} point2 - 第二个点 {Lat, Lon}
 * @returns {number} 距离（公里）
 */
export function calculateDistance(point1, point2) {
    const R = 6371; // 地球半径（公里）
    const dLat = toRadians(point2.Lat - point1.Lat);
    const dLon = toRadians(point2.Lon - point1.Lon);
    
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(toRadians(point1.Lat)) * Math.cos(toRadians(point2.Lat)) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

/**
 * 将角度转换为弧度
 * @param {number} degrees - 角度
 * @returns {number} 弧度
 */
function toRadians(degrees) {
    return degrees * (Math.PI / 180);
}

/**
 * 计算航线总距离
 * @param {Array} waypoints - 航路点数组
 * @returns {number} 总距离（公里）
 */
export function calculateTotalDistance(waypoints) {
    if (!Array.isArray(waypoints) || waypoints.length < 2) {
        return 0;
    }
    
    let totalDistance = 0;
    for (let i = 0; i < waypoints.length - 1; i++) {
        totalDistance += calculateDistance(waypoints[i], waypoints[i + 1]);
    }
    
    return totalDistance;
}

/**
 * 估算飞行时间
 * @param {number} distance - 距离（公里）
 * @param {number} averageSpeed - 平均速度（公里/小时），默认250
 * @returns {number} 飞行时间（小时）
 */
export function estimateFlightTime(distance, averageSpeed = 250) {
    return distance / averageSpeed;
}

/**
 * 计算航线统计信息
 * @param {Array} waypoints - 航路点数组
 * @returns {Object} 统计信息
 */
export function calculateRouteStats(waypoints) {
    if (!Array.isArray(waypoints) || waypoints.length < 2) {
        return {
            totalDistance: 0,
            estimatedTime: 0,
            waypointCount: waypoints?.length || 0,
            averageAltitude: 0,
            maxAltitude: 0,
            minAltitude: 0
        };
    }
    
    const totalDistance = calculateTotalDistance(waypoints);
    const estimatedTime = estimateFlightTime(totalDistance);
    
    const altitudes = waypoints.map(wp => wp.Alt || 0);
    const maxAltitude = Math.max(...altitudes);
    const minAltitude = Math.min(...altitudes);
    const averageAltitude = altitudes.reduce((sum, alt) => sum + alt, 0) / altitudes.length;
    
    return {
        totalDistance: Number(totalDistance.toFixed(2)),
        estimatedTime: Number(estimatedTime.toFixed(2)),
        waypointCount: waypoints.length,
        averageAltitude: Number(averageAltitude.toFixed(0)),
        maxAltitude,
        minAltitude
    };
}

/**
 * 导出航线为JSON格式
 * @param {Object} route - 航线对象
 * @param {string} filename - 文件名（可选）
 */
export function exportRouteAsJSON(route, filename) {
    const validation = validateRoute(route);
    if (!validation.isValid) {
        throw new Error(`航线数据无效: ${validation.errors.join(', ')}`);
    }
    
    const exportData = {
        ...route,
        exportedAt: new Date().toISOString(),
        version: '1.0',
        stats: calculateRouteStats(route.waypoints)
    };
    
    const dataStr = JSON.stringify(exportData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || `${route.name.replace(/[^a-z0-9]/gi, '_')}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    URL.revokeObjectURL(url);
}

/**
 * 导出航线为CSV格式
 * @param {Object} route - 航线对象
 * @param {string} filename - 文件名（可选）
 */
export function exportRouteAsCSV(route, filename) {
    const validation = validateRoute(route);
    if (!validation.isValid) {
        throw new Error(`航线数据无效: ${validation.errors.join(', ')}`);
    }
    
    const headers = ['序号', '名称', '经度', '纬度', '高度(米)'];
    const csvContent = [
        headers.join(','),
        ...route.waypoints.map((wp, index) => [
            index + 1,
            `"${wp.name}"`,
            wp.Lon,
            wp.Lat,
            wp.Alt || 0
        ].join(','))
    ].join('\n');
    
    const dataBlob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(dataBlob);
    
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || `${route.name.replace(/[^a-z0-9]/gi, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    URL.revokeObjectURL(url);
}

/**
 * 从JSON文件导入航线
 * @param {File} file - JSON文件
 * @returns {Promise<Object>} 航线对象
 */
export function importRouteFromJSON(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        
        reader.onload = (event) => {
            try {
                const routeData = JSON.parse(event.target.result);
                const validation = validateRoute(routeData);
                
                if (!validation.isValid) {
                    reject(new Error(`导入的航线数据无效: ${validation.errors.join(', ')}`));
                    return;
                }
                
                resolve(routeData);
            } catch (error) {
                reject(new Error(`解析JSON文件失败: ${error.message}`));
            }
        };
        
        reader.onerror = () => {
            reject(new Error('读取文件失败'));
        };
        
        reader.readAsText(file);
    });
}

/**
 * 生成航线的边界框
 * @param {Array} waypoints - 航路点数组
 * @returns {Object} 边界框 {minLon, maxLon, minLat, maxLat, center}
 */
export function calculateRouteBounds(waypoints) {
    if (!Array.isArray(waypoints) || waypoints.length === 0) {
        return null;
    }
    
    let minLon = waypoints[0].Lon;
    let maxLon = waypoints[0].Lon;
    let minLat = waypoints[0].Lat;
    let maxLat = waypoints[0].Lat;
    
    waypoints.forEach(wp => {
        minLon = Math.min(minLon, wp.Lon);
        maxLon = Math.max(maxLon, wp.Lon);
        minLat = Math.min(minLat, wp.Lat);
        maxLat = Math.max(maxLat, wp.Lat);
    });
    
    return {
        minLon,
        maxLon,
        minLat,
        maxLat,
        center: {
            lon: (minLon + maxLon) / 2,
            lat: (minLat + maxLat) / 2
        }
    };
}

/**
 * 格式化坐标显示
 * @param {number} coordinate - 坐标值
 * @param {string} type - 坐标类型 ('lon' 或 'lat')
 * @returns {string} 格式化后的坐标字符串
 */
export function formatCoordinate(coordinate, type) {
    const abs = Math.abs(coordinate);
    const degrees = Math.floor(abs);
    const minutes = Math.floor((abs - degrees) * 60);
    const seconds = ((abs - degrees) * 60 - minutes) * 60;
    
    const direction = type === 'lon' 
        ? (coordinate >= 0 ? 'E' : 'W')
        : (coordinate >= 0 ? 'N' : 'S');
    
    return `${degrees}°${minutes}'${seconds.toFixed(2)}"${direction}`;
}

export default {
    validateCoordinates,
    validateAltitude,
    validateWaypoint,
    validateRoute,
    calculateDistance,
    calculateTotalDistance,
    estimateFlightTime,
    calculateRouteStats,
    exportRouteAsJSON,
    exportRouteAsCSV,
    importRouteFromJSON,
    calculateRouteBounds,
    formatCoordinate
};
