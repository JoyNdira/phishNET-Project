# backend/app.py
# Flask backend for phishing detection

import sys
import os
import json
import time
import joblib
import numpy as np
import re
from urllib.parse import urlparse
from flask import Flask, request, jsonify
from flask_cors import CORS

# Add model directory to path
sys.path.append(os.path.join(os.path.dirname(__file__), '..', 'model'))

app = Flask(__name__)
CORS(app, origins=['chrome-extension://*', 'http://localhost:*'])

# Global variables
model = None
scaler = None
feature_columns = None

def extract_features_simple(url):
    """
    Extract simple, reliable features from a URL.
    This must match the training feature extraction.
    """
    parsed = urlparse(url)
    hostname = parsed.hostname or ''
    path = parsed.path or ''
    scheme = parsed.scheme or ''
    
    features = {}
    
    # 1. URL length
    features['url_length'] = len(url)
    
    # 2. Domain length
    features['domain_length'] = len(hostname)
    
    # 3. Is domain an IP address?
    ip_pattern = re.compile(r'^(\d{1,3}\.){3}\d{1,3}$')
    features['is_domain_ip'] = 1 if ip_pattern.match(hostname) else 0
    
    # 4. Number of subdomains (dots in hostname)
    features['num_subdomains'] = hostname.count('.')
    
    # 5. Has HTTPS
    features['has_https'] = 1 if scheme == 'https' else 0
    
    # 6. Number of digits in URL
    features['num_digits'] = sum(c.isdigit() for c in url)
    
    # 7. Number of special characters
    special_chars = ['@', '%', '&', '=', '?', '/', '-', '_', '.', ':', ';', ',', '!', '~', '*', "'", '(', ')']
    features['num_special_chars'] = sum(url.count(c) for c in special_chars)
    
    # 8. Number of alphabetic characters
    features['num_letters'] = sum(c.isalpha() for c in url)
    
    # 9. Ratio of digits to length
    features['digit_ratio'] = features['num_digits'] / len(url) if len(url) > 0 else 0
    
    # 10. Ratio of special chars to length
    features['special_ratio'] = features['num_special_chars'] / len(url) if len(url) > 0 else 0
    
    # 11. Has suspicious keywords
    suspicious_keywords = ['login', 'verify', 'secure', 'update', 'confirm', 'bank', 'paypal', 'signin', 'account', 'password']
    url_lower = url.lower()
    features['has_suspicious_word'] = 1 if any(kw in url_lower for kw in suspicious_keywords) else 0
    
    # 12. Has legitimate TLD
    tld_parts = hostname.split('.')
    tld = tld_parts[-1] if len(tld_parts) > 1 else 'unknown'
    legitimate_tlds = ['gov', 'edu', 'mil', 'org']
    features['is_legitimate_tld'] = 1 if tld in legitimate_tlds else 0
    
    # 13. Number of dots in path
    features['dots_in_path'] = path.count('.')
    
    # 14. Number of slashes in path
    features['slashes_in_path'] = path.count('/')
    
    # 15. URL depth (number of slashes)
    features['url_depth'] = url.count('/')
    
    # 16. Has @ symbol
    features['has_at_symbol'] = 1 if '@' in url else 0
    
    # 17. Has % encoding
    features['has_encoding'] = 1 if '%' in url else 0
    
    # 18. Contains numbers in domain
    features['numbers_in_domain'] = 1 if any(c.isdigit() for c in hostname) else 0
    
    return features

def load_model():
    """Load the trained model and preprocessing tools."""
    global model, scaler, feature_columns
    
    print("=" * 60)
    print("LOADING PHISHING DETECTION MODEL")
    print("=" * 60)
    
    try:
        model = joblib.load('model/phishing_model.pkl')
        print("  SUCCESS: Model loaded")
        
        scaler = joblib.load('model/scaler.pkl')
        print("  SUCCESS: Scaler loaded")
        
        with open('model/feature_columns.json', 'r') as f:
            feature_columns = json.load(f)
        print(f"  SUCCESS: {len(feature_columns)} features loaded")
        
        return True
    except Exception as e:
        print(f"  ERROR: {e}")
        return False

@app.route('/health', methods=['GET'])
def health_check():
    return jsonify({'status': 'ok', 'message': 'Phishing detector backend is running'})

@app.route('/predict', methods=['POST'])
def predict():
    data = request.get_json()
    
    if not data or 'url' not in data:
        return jsonify({'error': 'Missing URL'}), 400
    
    url = data['url']
    
    try:
        start_time = time.time()
        
        # Extract features
        features = extract_features_simple(url)
        
        # Convert to DataFrame in correct order
        import pandas as pd
        X = pd.DataFrame([features])
        X = X[feature_columns]
        
        # Scale features
        X_scaled = scaler.transform(X)
        
        # Make prediction
        prediction = int(model.predict(X_scaled)[0])
        probability = float(model.predict_proba(X_scaled)[0][1])
        
        inference_time = (time.time() - start_time) * 1000
        
        return jsonify({
            'url': url,
            'prediction': prediction,
            'probability': probability,
            'label': 'legitimate' if prediction == 1 else 'phishing',
            'time_ms': round(inference_time, 2)
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == "__main__":
    if not load_model():
        print("\nRun model/retrain.py first to train the model.")
        exit(1)
    
    print("\n" + "=" * 60)
    print("Starting Flask server...")
    print("=" * 60)
    app.run(host='127.0.0.1', port=5000, debug=True)
    