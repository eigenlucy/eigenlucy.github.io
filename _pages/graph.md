---
layout: page
title: knowledge graph
permalink: /graph/
description: how everything on this site connects. generated from the site itself on every build.
nav: false
---

<div id="site-graph" data-src="{{ '/assets/json/site-graph.json' | relative_url }}">
  <div class="sg-toolbar">
    <input type="search" class="sg-search form-control" placeholder="search nodes…" aria-label="Search nodes" list="sg-titles">
    <datalist id="sg-titles"></datalist>
    <div class="sg-controls">
      <select class="sg-layout form-control" aria-label="Graph layout"></select>
      <button type="button" class="sg-icon sg-info-btn" aria-label="About this layout" aria-expanded="false"><i class="fa-solid fa-circle-info"></i></button>
      <details class="sg-options">
        <summary class="sg-icon" aria-label="Options"><i class="fa-solid fa-sliders"></i></summary>
        <div class="sg-options-body">
          <fieldset>
            <legend>edges</legend>
            <label><input type="checkbox" data-sg-edge="link" checked> links</label>
            <label><input type="checkbox" data-sg-edge="tag" checked> tags</label>
            <label><input type="checkbox" data-sg-edge="category" checked> categories</label>
            <label><input type="checkbox" data-sg-edge="subtag" checked> tag hierarchy</label>
          </fieldset>
          <fieldset>
            <legend>3d</legend>
            <label><input type="checkbox" data-sg-opt="rotate" checked> auto-rotate</label>
            <label><input type="checkbox" data-sg-opt="particles" checked> particles</label>
          </fieldset>
          <fieldset>
            <legend>2d</legend>
            <label><input type="checkbox" data-sg-opt="labels" checked> labels</label>
          </fieldset>
        </div>
      </details>
      <button type="button" class="sg-icon sg-fullscreen" aria-label="Fullscreen"><i class="fa-solid fa-expand"></i></button>
    </div>
    <div class="sg-legend" role="group" aria-label="Show node types"></div>
  </div>
  <p class="sg-info" hidden></p>
  <div class="sg-body">
    <div class="sg-stage">
      <svg class="sg-canvas" role="img" aria-label="Graph of site pages, tags and categories" hidden></svg>
    </div>
    <aside class="sg-panel" aria-live="polite"></aside>
  </div>
  <noscript><p>This page needs JavaScript. The raw data is at <a href="{{ '/assets/json/site-graph.json' | relative_url }}">site-graph.json</a>.</p></noscript>
</div>

<script src="{{ site.third_party_libraries.d3.url.js }}" integrity="{{ site.third_party_libraries.d3.integrity.js }}" crossorigin="anonymous"></script>
<script type="importmap">
  { "imports": { "three": "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js", "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/" } }
</script>
<script defer src="{{ '/assets/js/site-graph.js' | relative_url | bust_file_cache }}"></script>
<script type="module" src="{{ '/assets/js/site-graph-3d.js' | relative_url | bust_file_cache }}" onerror="window.SiteGraph && window.SiteGraph.fallback()"></script>

<style>
  #site-graph { --sg-post: #e4572e; --sg-eigenlucy: #b5179e; --sg-project: #2a9d8f; --sg-news: #e9c46a; --sg-page: #6c8ebf; --sg-tag: #8d99ae; --sg-category: #7b2cbf; }
  #site-graph[data-palette="garden"] { --sg-post: #e8eddf; --sg-eigenlucy: #b88a9a; --sg-project: #d4e4be; --sg-news: #c49a7c; --sg-page: #8ba5b8; --sg-tag: #b8d192; --sg-category: #b8937a; }
  #site-graph[data-palette="garden"] .sg-dot { box-shadow: 0 0 0 1px #6b7568; }
  .sg-toolbar { display: flex; flex-wrap: wrap; gap: .5rem 1rem; align-items: center; margin-bottom: .5rem; }
  .sg-search, .sg-layout { background: var(--global-bg-color); color: var(--global-text-color); border-color: var(--global-divider-color); }
  .sg-search { max-width: 16rem; }
  .sg-layout { width: auto; padding-right: 1.5rem; }
  .sg-controls { display: flex; align-items: center; gap: .35rem; position: relative; }
  .sg-icon { background: none; border: 0; color: var(--global-text-color); opacity: .75; padding: .25rem .4rem; cursor: pointer; list-style: none; }
  .sg-icon:hover { opacity: 1; color: var(--global-theme-color); }
  .sg-options summary::-webkit-details-marker { display: none; }
  .sg-options-body { position: absolute; z-index: 5; top: 2.4rem; right: 0; min-width: 12rem; padding: .6rem .8rem; background: var(--global-bg-color); border: 1px solid var(--global-divider-color); border-radius: .5rem; box-shadow: 0 4px 16px rgba(0,0,0,.15); font-size: .85rem; }
  .sg-options fieldset { margin-bottom: .4rem; }
  .sg-options legend { font-size: .7rem; text-transform: uppercase; letter-spacing: .05em; opacity: .6; margin: 0; }
  .sg-options label { display: block; margin: 0; }
  .sg-info { font-size: .85rem; opacity: .8; margin: -.2rem 0 .5rem; }
  .sg-legend { display: flex; flex-wrap: wrap; gap: .35rem; }
  .sg-chip { border: 1px solid var(--global-divider-color); background: none; color: var(--global-text-color); border-radius: 1rem; padding: .1rem .6rem; font-size: .8rem; cursor: pointer; }
  .sg-chip[aria-pressed="false"] { opacity: .4; text-decoration: line-through; }
  .sg-chip small { opacity: .6; }
  .sg-dot { display: inline-block; width: .7em; height: .7em; border-radius: 50%; margin-right: .35em; vertical-align: baseline; }
  .sg-body { display: flex; gap: 1rem; }
  .sg-stage { flex: 1 1 auto; min-width: 0; height: 72vh; position: relative; overflow: hidden; border: 1px solid var(--global-divider-color); border-radius: .5rem; background: var(--global-bg-color); }
  .sg-stage:fullscreen { height: 100vh; border-radius: 0; }
  #site-graph[data-palette="garden"] .sg-stage { background: #2a3328; border-color: #2a3328; }
  .sg-canvas { display: block; width: 100%; height: 100%; cursor: grab; touch-action: none; }
  .sg-3d { position: absolute; inset: 0; }
  .sg-3d-canvas { display: block; width: 100%; height: 100%; touch-action: none; cursor: grab; }
  .sg-3d-labels { position: absolute; inset: 0; pointer-events: none; }
  .sg-3d-label { position: absolute; left: 0; top: 0; white-space: nowrap; font-size: 11px; color: #e8eddf; text-shadow: 0 1px 3px #1a1f18, 0 0 6px #1a1f18; }
  .sg-3d-label-main { font-size: 13px; color: #f8faf5; font-weight: 600; }
  .sg-3d-label-folder { font-size: 12px; color: #b8d192; letter-spacing: .04em; }
  .sg-light .sg-3d-label { color: var(--global-text-color); text-shadow: 0 0 3px var(--global-bg-color), 0 0 6px var(--global-bg-color); }
  .sg-light .sg-3d-label-main { color: var(--global-text-color); }
  .sg-3d-tooltip { position: absolute; left: 0; top: 0; pointer-events: none; z-index: 2; padding: 4px 8px; border-radius: 4px; background: rgba(26, 31, 24, .88); color: #f5f5f5; font-size: 11px; white-space: nowrap; max-width: 320px; overflow: hidden; text-overflow: ellipsis; }
  .sg-panel { flex: 0 0 18rem; max-height: 72vh; overflow-y: auto; font-size: .9rem; }
  .sg-panel h3 { font-size: 1.15rem; margin-top: 0; }
  .sg-panel h4 { font-size: .8rem; text-transform: uppercase; letter-spacing: .05em; opacity: .7; margin: 1rem 0 .3rem; }
  .sg-panel ul { list-style: none; padding: 0; margin: 0; }
  .sg-meta, .sg-hint { opacity: .75; }
  .sg-link { background: none; border: 0; padding: .1rem 0; color: var(--global-theme-color); text-align: left; cursor: pointer; }
  .sg-link:hover { text-decoration: underline; }
  @media (max-width: 768px) { .sg-body { flex-direction: column; } .sg-panel { flex-basis: auto; max-height: none; } .sg-stage { height: 60vh; } }

  .sg-edge { fill: none; stroke: var(--global-text-color); stroke-opacity: .18; stroke-width: 1; }
  .sg-edge-link { stroke-opacity: .45; stroke-width: 1.4; }
  .sg-edge-subtag { stroke-dasharray: 3 3; }
  .sg-node circle { stroke: var(--global-bg-color); stroke-width: 1.5; cursor: pointer; }
  .sg-node text { fill: var(--global-text-color); font-size: 10px; text-anchor: middle; pointer-events: none; paint-order: stroke; stroke: var(--global-bg-color); stroke-width: 3px; display: none; }
  .sg-node:focus { outline: none; }
  .sg-node:focus circle, .sg-pinned circle { stroke: var(--global-theme-color); stroke-width: 3; }
  .sg-labels-on .sg-labeled text, .sg-pinned text, .sg-zoomed .sg-node text, .sg-focus .sg-on text { display: block; }
  .sg-focus .sg-node:not(.sg-on) { opacity: .15; }
  .sg-focus .sg-edge:not(.sg-on) { stroke-opacity: .05; }
  .sg-focus .sg-edge.sg-on { stroke-opacity: .8; stroke: var(--global-theme-color); }

  .sg-post { fill: var(--sg-post); } .sg-dot.sg-post { background: var(--sg-post); }
  .sg-eigenlucy { fill: var(--sg-eigenlucy); } .sg-dot.sg-eigenlucy { background: var(--sg-eigenlucy); }
  .sg-project { fill: var(--sg-project); } .sg-dot.sg-project { background: var(--sg-project); }
  .sg-news { fill: var(--sg-news); } .sg-dot.sg-news { background: var(--sg-news); }
  .sg-page { fill: var(--sg-page); } .sg-dot.sg-page { background: var(--sg-page); }
  .sg-tag { fill: var(--sg-tag); } .sg-dot.sg-tag { background: var(--sg-tag); }
  .sg-category { fill: var(--sg-category); } .sg-dot.sg-category { background: var(--sg-category); }
</style>
