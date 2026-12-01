# Builds a knowledge graph of the site at build time and writes it to
# /assets/json/site-graph.json, rendered by /graph/ (assets/js/site-graph.js).
#
# Nodes: posts, projects, eigenlucy pages, news, titled pages, tags, categories.
# Edges:
#   link      - a document's source mentions another document's URL
#   tag       - a document carries a tag
#   category  - a document is in a category
#   subtag    - parent/child relation from _data/tag_hierarchy.yml

require "json"
require "set"

module Jekyll
  class SiteGraphGenerator < Generator
    safe true
    priority :lowest # after jekyll-archives and project-tag-pages

    OUTPUT_DIR = "assets/json"
    OUTPUT_NAME = "site-graph.json"
    COLLECTION_TYPES = { "posts" => "post", "projects" => "project", "eigenlucy" => "eigenlucy", "news" => "news" }.freeze
    # Characters that may legitimately follow a URL path in source text
    URL_END = %r{[/"'\)\s#?<>\]]|\z}
    INDEX_URLS = %w[/ /blog/ /projects/ /news/].freeze

    def generate(site)
      nodes = {}
      edges = Set.new
      docs = []

      COLLECTION_TYPES.each do |name, type|
        collection = site.collections[name]
        next unless collection
        collection.docs.each do |doc|
          next if doc.data["published"] == false || doc.data["redirect"]
          node = doc_node(doc, type)
          nodes[node[:id]] = node
          docs << [node[:id], doc]
        end
      end

      site.pages.each do |page|
        next unless page.html? && page.data["title"].is_a?(String)
        next if page.data["redirect"] || page.data["sitemap"] == false
        next if page.url =~ %r{^/(blog/(tag|category|page\d+|\d{4})/|404)}
        next if page.url == "/graph/" || page.data["dropdown"]
        node = doc_node(page, "page")
        nodes[node[:id]] ||= node
        docs << [node[:id], page]
      end

      add_link_edges(docs, nodes, edges)
      add_taxonomy(site, docs, nodes, edges)

      degree = Hash.new(0)
      edges.each { |s, t, _| degree[s] += 1; degree[t] += 1 }
      nodes.each_value { |n| n[:degree] = degree[n[:id]] }

      data = {
        generated: site.time.utc.iso8601,
        nodes: nodes.values,
        edges: edges.map { |s, t, k| { source: s, target: t, kind: k } },
      }

      page = PageWithoutAFile.new(site, site.source, OUTPUT_DIR, OUTPUT_NAME)
      page.content = JSON.generate(data)
      page.data["layout"] = nil
      page.data["sitemap"] = false
      site.pages << page
    end

    private

    def doc_node(doc, type)
      data = doc.data
      date = data["date"]
      title = strip_html(data["title"].to_s)
      description = strip_html(data["description"].to_s)
      if type == "news"
        # News items have no real title; use the opening of the text instead.
        text = strip_html(doc.content.to_s.gsub(/\{[%{].*?[%}]\}/m, "")).gsub(/\s+/, " ")
        title = text.length > 60 ? "#{text[0, 57].rstrip}…" : text
        title = "news" if title.empty?
        description = text
      end
      {
        id: doc.url,
        title: title,
        type: type,
        url: doc.url,
        description: description[0, 240],
        date: %w[post news eigenlucy].include?(type) && date.respond_to?(:strftime) ? date.strftime("%Y-%m-%d") : nil,
        tags: Array(data["tags"]).map(&:to_s),
      }
    end

    def strip_html(s)
      s.gsub(/<[^>]+>/, "").strip
    end

    def add_link_edges(docs, nodes, edges)
      # Index pages are linked from nearly everything (back-links), which is noise.
      targets = nodes.keys.reject { |u| INDEX_URLS.include?(u) }.map { |u| [u, Regexp.new(Regexp.escape(u.chomp("/")) + "(?:" + URL_END.source + ")")] }
      docs.each do |id, doc|
        content = doc.content.to_s
        targets.each do |url, re|
          next if url == id
          edges << [id, url, "link"] if content.match?(re)
        end
      end
    end

    # Tags and categories share one node per slug, so "electrical engineering" used as both a
    # tag and a category (or spelled "electrical-engineering") is a single node. It is typed
    # "category" only if the name is never used as a tag; otherwise it is a tag and points at
    # the tag page (project-tag-pages.rb generates a tag page for every category too).
    def add_taxonomy(site, docs, nodes, edges)
      names = {}  # slug -> display name (prefer the spaced spelling)
      as_tag = Set.new
      uses = []   # [doc_id, slug, kind]
      remember = lambda do |name, kind|
        name = name.to_s.strip
        return nil if name.empty?
        slug = Utils.slugify(name)
        names[slug] = name if names[slug].nil? || (name.include?(" ") && !names[slug].include?(" "))
        as_tag << slug if kind == "tag" || kind == "subtag"
        slug
      end

      docs.each do |id, doc|
        Array(doc.data["tags"]).each { |t| (slug = remember.(t, "tag")) && uses << [id, slug, "tag"] }
        (Array(doc.data["categories"]) + Array(doc.data["category"])).each do |c|
          (slug = remember.(c, "category")) && uses << [id, slug, "category"]
        end
      end
      hierarchy = site.data["tag_hierarchy"].is_a?(Hash) ? site.data["tag_hierarchy"] : {}
      hierarchy.each do |parent, children|
        pslug = remember.(parent, "subtag")
        Array(children).each { |child| (cslug = remember.(child, "subtag")) && uses << [pslug, cslug, "subtag"] }
      end

      # Category archives only exist for post categories; collection-only categories get a tag page instead.
      category_pages = site.pages.map(&:url).grep(%r{^/blog/category/}).to_set
      node_for = lambda do |slug|
        type = as_tag.include?(slug) ? "tag" : "category"
        url = "/blog/#{type}/#{slug}/"
        url = "/blog/tag/#{slug}/" if type == "category" && !category_pages.include?(url)
        nodes[url] ||= { id: url, title: names[slug], type: type, url: url, description: "", date: nil, tags: [] }
        url
      end

      # One edge per (source, target): a doc that both tags and categorises the same name gets a "tag" edge.
      seen = {}
      uses.each do |src, slug, kind|
        source = kind == "subtag" ? node_for.(src) : src
        target = node_for.(slug)
        next if source == target
        key = [source, target]
        next if seen[key] == "tag" || seen[key] == "subtag"
        edges.delete([source, target, seen[key]]) if seen[key]
        seen[key] = kind
        edges << [source, target, kind]
      end
    end
  end
end
