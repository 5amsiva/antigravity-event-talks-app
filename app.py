import os
import re
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template

app = Flask(__name__, template_folder='templates', static_folder='static')

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
NAMESPACES = {'atom': 'http://www.w3.org/2005/Atom'}

def parse_updates(content_html):
    """
    Parses the HTML content of a release note entry to extract individual update items.
    Each item starts with a heading like <h3>Feature</h3>, <h3>Issue</h3>, etc.
    """
    if not content_html:
        return []
    
    # Pattern to find h3 tag content and the text/HTML up to the next h3 tag or end of string
    pattern = r'<h3>(.*?)</h3>(.*?)(?=<h3>|$)'
    matches = re.findall(pattern, content_html, re.DOTALL)
    
    updates = []
    for match in matches:
        update_type = match[0].strip()
        update_body = match[1].strip()
        
        # Strip HTML tags to get plain text for Twitter sharing
        # Use regex to strip tags
        text_content = re.sub(r'<[^>]+>', '', update_body).strip()
        # Collapse multiple spaces and newlines
        text_content = re.sub(r'\s+', ' ', text_content)
        
        updates.append({
            'type': update_type,
            'html': update_body,
            'text': text_content
        })
        
    # Fallback if no <h3> tags are found (though GCP release notes feeds consistently use them)
    if not updates:
        text_content = re.sub(r'<[^>]+>', '', content_html).strip()
        text_content = re.sub(r'\s+', ' ', text_content)
        updates.append({
            'type': 'Update',
            'html': content_html,
            'text': text_content
        })
        
    return updates

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    try:
        req = urllib.request.Request(
            FEED_URL,
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) BQReleaseTracker/1.0'}
        )
        with urllib.request.urlopen(req, timeout=15) as response:
            xml_data = response.read()
            
        root = ET.fromstring(xml_data)
        entries_data = []
        
        for entry in root.findall('atom:entry', NAMESPACES):
            # Extract basic entry fields
            title_el = entry.find('atom:title', NAMESPACES)
            title = title_el.text.strip() if title_el is not None else "Unknown Date"
            
            id_el = entry.find('atom:id', NAMESPACES)
            entry_id = id_el.text.strip() if id_el is not None else ""
            
            updated_el = entry.find('atom:updated', NAMESPACES)
            updated = updated_el.text.strip() if updated_el is not None else ""
            
            # Find the alternate link (pointing to the release notes website page)
            link = ""
            for l in entry.findall('atom:link', NAMESPACES):
                if l.get('rel') == 'alternate':
                    link = l.get('href', '')
                    break
            
            # Extract content HTML
            content_el = entry.find('atom:content', NAMESPACES)
            content_html = content_el.text if content_el is not None else ""
            
            # Parse individual update segments inside this day's entry
            updates = parse_updates(content_html)
            
            entries_data.append({
                'date': title,
                'id': entry_id,
                'updated': updated,
                'link': link,
                'updates': updates
            })
            
        return jsonify({
            'status': 'success',
            'notes': entries_data
        })
        
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

if __name__ == '__main__':
    # Default port for dev server is 5000
    app.run(host='127.0.0.1', port=5000, debug=True)
