// ==UserScript==
// @name         简历填表助手
// @namespace    http://tampermonkey.net/
// @version      2.0
// @description  配合 resume.yaml 系统，自动填充奖学金/网申表单
// @author       You
// @match        *://*/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// ==/UserScript==

(function() {
    'use strict';

    // ============ 配置区 ============
    const CONFIG = {
        // 数据来源: 'paste' = 手动粘贴, 'server' = 本地 JSON 服务
        dataSource: 'paste',
        serverUrl: 'http://localhost:8080/api/resume.json',

        // 字段映射: { 网页字段关键词: yaml字段名 }
        fieldMapping: {
            '获奖名称': 'title',      '奖项名称': 'title',
            '活动名称': 'title',      '项目名称': 'title',
            '名称': 'title',
            '获奖时间': 'date',       '活动时间': 'date',
            '时间': 'date',
            '颁发单位': 'organization', '主办单位': 'organization',
            '单位': 'organization',
            '获奖等级': 'level',      '等级': 'level',
            '奖项级别': 'level',
            '等次': 'rank',           '名次': 'rank',
            '担任职务': 'role',       '职务': 'role',
            '角色': 'role',
            '描述': 'description',   '说明': 'description',
            '简介': 'description',
            '类别': 'category',
        },

        // 场景标签: 根据网页标题自动识别
        sceneTags: {
            '国家奖学金':    ['国奖'],
            '校一等奖学金':  ['校一等奖学金'],
            '交换生':        ['交换生'],
            '保研':          ['保研'],
            '技术':          ['求职-技术'],
            '实习':          ['求职-技术', '求职-综合'],
        },
    };

    let records = [];
    let panelVisible = false;

    // ============ 数据加载 ============
    function parseCSV(text) {
        const lines = text.trim().split('\n');
        if (lines.length < 2) return [];

        const headers = lines[0].split(',').map(h => h.trim().replace(/^\uFEFF/, ''));
        const result = [];

        for (let i = 1; i < lines.length; i++) {
            // 简单 CSV 解析（支持双引号包裹的字段）
            const row = {};
            let field = '';
            let inQuote = false;
            let col = 0;

            for (let j = 0; j <= lines[i].length; j++) {
                const ch = lines[i][j];
                if (inQuote) {
                    if (ch === '"') {
                        if (lines[i][j + 1] === '"') {
                            field += '"';
                            j++;
                        } else {
                            inQuote = false;
                        }
                    } else {
                        field += ch || '';
                    }
                } else if (ch === ',' || j === lines[i].length) {
                    const key = headers[col];
                    if (key) row[key] = field.trim();
                    field = '';
                    col++;
                } else if (ch === '"') {
                    inQuote = true;
                } else {
                    field += ch;
                }
            }
            if (Object.keys(row).length > 0) result.push(row);
        }
        return result;
    }

    function loadFromPaste(csvText) {
        records = parseCSV(csvText);
        GM_setValue('resume_cache', csvText);
        updateStatus(`已加载 ${records.length} 条记录`);
    }

    function loadFromServer() {
        GM_xmlhttpRequest({
            method: 'GET',
            url: CONFIG.serverUrl,
            onload: function(resp) {
                if (resp.status === 200) {
                    try {
                        const data = JSON.parse(resp.responseText);
                        records = data.achievements || [];
                        updateStatus(`从服务端加载 ${records.length} 条`);
                    } catch (e) {
                        updateStatus('JSON 解析失败', true);
                    }
                } else {
                    updateStatus('服务端连接失败', true);
                }
            },
            onerror: function() {
                updateStatus('请求失败，请检查本地服务', true);
            }
        });
    }

    function loadCachedData() {
        const cached = GM_getValue('resume_cache', '');
        if (cached) {
            records = parseCSV(cached);
            return true;
        }
        return false;
    }

    // ============ 场景检测 ============
    function detectScene() {
        const pageText = document.title + ' ' + (document.body?.innerText || '').substring(0, 500);
        for (const [sceneName, tags] of Object.entries(CONFIG.sceneTags)) {
            if (pageText.includes(sceneName)) return tags;
        }
        return null;
    }

    function getFilteredRecords() {
        const sceneTags = detectScene();
        let filtered = records.filter(r => r.proof === 'true' || r.proof_status === '已归档');

        if (sceneTags) {
            filtered = filtered.filter(r => {
                const audiences = r.audiences || r.audience || '';
                return sceneTags.some(t => audiences.includes(t));
            });
        }

        // 按 priority 降序
        filtered.sort((a, b) => (parseInt(b.priority) || 0) - (parseInt(a.priority) || 0));
        return filtered;
    }

    // ============ 表单检测与填充 ============
    function findInputByLabel(keyword) {
        const labels = document.querySelectorAll('label, td, th, .el-form-item__label, .ant-form-item-label');
        for (const label of labels) {
            if (label.textContent.includes(keyword)) {
                const input = label.querySelector('input, textarea, select') ||
                    label.closest('tr, .el-form-item, .ant-form-item')?.querySelector('input, textarea, select');
                if (input && ['INPUT', 'TEXTAREA', 'SELECT'].includes(input.tagName)) {
                    return input;
                }
            }
        }
        // fallback: placeholder 匹配
        for (const input of document.querySelectorAll('input, textarea')) {
            if ((input.placeholder || '').includes(keyword)) return input;
        }
        return null;
    }

    function fillForm(record) {
        let filled = 0;
        const missed = [];

        for (const [keyword, field] of Object.entries(CONFIG.fieldMapping)) {
            const input = findInputByLabel(keyword);
            if (input && record[field]) {
                input.value = record[field];
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
                filled++;
            } else if (input && !record[field]) {
                missed.push(keyword);
            }
        }
        return { filled, missed };
    }

    // ============ UI 面板 ============
    function createPanel() {
        const panel = document.createElement('div');
        panel.id = 'resume-helper-v2';
        const filtered = getFilteredRecords();
        const scene = detectScene();

        panel.innerHTML = `
            <div style="
                position:fixed; top:80px; right:20px; width:340px;
                background:white; border:2px solid #2E4057; border-radius:8px;
                padding:16px; font-family:system-ui,sans-serif; font-size:13px;
                z-index:99999; box-shadow:0 4px 24px rgba(0,0,0,0.15);
                max-height:80vh; overflow-y:auto;
            ">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                    <strong style="font-size:15px;color:#2E4057;">简历填表助手 v2</strong>
                    <button id="rh2-close" style="background:none;border:none;cursor:pointer;font-size:18px;">x</button>
                </div>

                <div id="rh2-status" style="
                    padding:8px;background:#f0f4f8;border-radius:4px;
                    margin-bottom:12px;font-size:12px;
                ">状态：未加载数据</div>

                <div style="margin-bottom:12px;">
                    <label style="display:block;margin-bottom:4px;font-weight:bold;">
                        粘贴数据 (CSV)：
                    </label>
                    <textarea id="rh2-csv" style="
                        width:100%;height:80px;font-size:11px;
                        border:1px solid #ccc;border-radius:4px;padding:4px;
                    " placeholder="在此粘贴 CSV 内容..."></textarea>
                    <button id="rh2-load" style="
                        margin-top:4px;width:100%;padding:6px;
                        background:#2E4057;color:white;border:none;border-radius:4px;cursor:pointer;
                    ">加载数据</button>
                </div>

                <div style="margin-bottom:12px;">
                    <label style="display:block;margin-bottom:4px;font-weight:bold;">
                        选择记录填充：
                    </label>
                    <select id="rh2-select" style="
                        width:100%;padding:4px;border:1px solid #ccc;border-radius:4px;
                    ">${buildSelectOptions(filtered)}</select>
                    <button id="rh2-fill" style="
                        margin-top:4px;width:100%;padding:6px;
                        background:#0395DE;color:white;border:none;border-radius:4px;cursor:pointer;
                    ">一键填充当前表单</button>
                </div>

                <div style="font-size:11px;color:#666;border-top:1px solid #eee;padding-top:8px;">
                    <div>当前场景：${scene ? scene.join(', ') : '未识别 (显示全部已归档)'}</div>
                    <div>可填充：${filtered.length} 条</div>
                </div>
            </div>
        `;
        document.body.appendChild(panel);

        // 事件绑定
        document.getElementById('rh2-close').onclick = () => {
            panel.style.display = 'none';
            panelVisible = false;
        };
        document.getElementById('rh2-load').onclick = () => {
            const text = document.getElementById('rh2-csv').value;
            if (text.trim()) {
                loadFromPaste(text);
                refreshSelect();
            }
        };
        document.getElementById('rh2-fill').onclick = () => {
            const idx = parseInt(document.getElementById('rh2-select').value);
            if (isNaN(idx) || idx >= records.length) return;
            const { filled, missed } = fillForm(records[idx]);
            let msg = `已填充 ${filled} 个字段`;
            if (missed.length) msg += ` (未匹配: ${ missed.slice(0, 3).join(', ') })`;
            updateStatus(msg);
        };

        if (loadCachedData()) {
            updateStatus(`已从缓存加载 ${records.length} 条`);
            refreshSelect();
        }
        panelVisible = true;
    }

    function buildSelectOptions(filtered) {
        if (!filtered.length) return '<option>无匹配记录</option>';
        return filtered.map((r, i) => {
            const idx = records.indexOf(r);
            return `<option value="${idx}">[${r.category || '?'}] ${r.title || '未命名'} (${r.date || ''})</option>`;
        }).join('');
    }

    function refreshSelect() {
        const sel = document.getElementById('rh2-select');
        if (sel) sel.innerHTML = buildSelectOptions(getFilteredRecords());
    }

    function updateStatus(msg, isError) {
        const el = document.getElementById('rh2-status');
        if (el) {
            el.textContent = `状态：${msg}`;
            el.style.background = isError ? '#ffebee' : '#f0f4f8';
            el.style.color = isError ? '#c62828' : '#333';
        }
    }

    function togglePanel() {
        const panel = document.getElementById('resume-helper-v2');
        if (panel) {
            panel.style.display = panelVisible ? 'none' : 'block';
            panelVisible = !panelVisible;
        } else {
            createPanel();
        }
    }

    // ============ 初始化 ============
    GM_registerMenuCommand('打开简历填表助手', togglePanel);

    // 悬浮按钮
    const btn = document.createElement('button');
    btn.textContent = '\u{1F4CB}';
    btn.style.cssText = `
        position:fixed;bottom:30px;right:30px;width:50px;height:50px;
        border-radius:50%;background:#2E4057;color:white;border:none;
        font-size:20px;cursor:pointer;z-index:99999;
        box-shadow:0 2px 12px rgba(0,0,0,0.2);
    `;
    btn.onclick = togglePanel;
    document.body.appendChild(btn);

    console.log('[简历助手 v2] 已就绪，点击右下角按钮打开面板');
})();
