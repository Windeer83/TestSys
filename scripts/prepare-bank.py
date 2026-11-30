"""Build the deployable question bank from preserved sources and reviewed explanations."""
from __future__ import annotations

import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'


def load(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def build(require_complete=False):
    explanations = {}
    for path in sorted(DATA.glob('explanations-*.json')):
        for key, value in load(path).items():
            if key in explanations:
                raise ValueError(f'Duplicate explanation: {key}')
            explanations[key] = value
    questions, courses, sources, normalized_types = [], [], [], []
    power = []
    for path in sorted((DATA / 'source').glob('电力交易官方_题库_*.json')):
        rows = load(path)
        power.extend((q, path.name) for q in rows)
        sources.append({'file': path.name, 'count': len(rows), 'sha256': hashlib.sha256(path.read_bytes()).hexdigest()})
    power.sort(key=lambda item: item[0]['id'])
    groups = [(1, '电力交易', power)]
    for chapter in range(1, 9):
        path = DATA / 'source' / f'carbon_management_chapter{chapter}_questions.json'
        rows = load(path)
        sources.append({'file': path.name, 'count': len(rows), 'sha256': hashlib.sha256(path.read_bytes()).hexdigest()})
        topic = ['碳管理基础', '碳排放核算', '碳资产管理', '碳排放权交易', '碳减排管理', '碳排放监管', '低碳文化建设', '典型行业碳管理'][chapter - 1]
        groups.append((chapter + 1, f'碳管理第{chapter}章 · {topic}', [(q, path.name) for q in rows]))
    for course, title, rows in groups:
        courses.append({'number': course, 'name': title, 'count': len(rows)})
        for q, filename in rows:
            letters = [o['id'] for o in q['options']]
            assert letters == [chr(65 + i) for i in range(len(letters))], q['id']
            assert q['answer'] and all(a in letters for a in q['answer']), q['id']
            assert q['type'] in ('single', 'multiple'), q['id']
            answer = ''.join(sorted(q['answer']))
            option_texts = [o['text'] for o in q['options']]
            is_judgment = len(option_texts) == 2 and set(t.strip().strip('。.') for t in option_texts) in ({'正确', '错误'}, {'对', '错'})
            question_type = '判断题' if is_judgment else '多选题' if q['type'] == 'multiple' else '单选题'
            if is_judgment:
                normalized_types.append(q['id'])
            explanation = explanations.get(q['id'], q.get('explanation', ''))
            if isinstance(explanation, str):
                explanation = {'note': explanation}
            questions.append({
                'id': q['id'],
                'number': int(q['id'].split('-')[1]) + (1200 if course > 1 else 0),
                'type': question_type,
                'stem': q['stem'], 'options': option_texts,
                'courses': [course], 'answer': answer,
                'answerDisplay': '；'.join(f"{o['id']}. {o['text']}" for o in q['options'] if o['id'] in answer),
                'verification': explanation.get('verification', 'system'), 'note': explanation['note'],
                'sources': explanation.get('sources', []),
                'knowledgePoint': explanation.get('topic', q.get('knowledgePoint', title)),
                'sourceFile': filename,
            })
    ids = [q['id'] for q in questions]
    assert len(ids) == len(set(ids)), 'Duplicate question IDs'
    assert not (set(explanations) - set(ids)), f'Unknown explanation IDs: {set(explanations) - set(ids)}'
    missing = [q['id'] for q in questions if not q['note'].strip()]
    if require_complete and missing:
        raise ValueError(f'Missing explanations ({len(missing)}): {missing[:10]}')
    bank = {'version': '', 'courses': courses, 'questions': questions,
            'notice': '保留原题库及教材口径；政策题按题干所引版本学习。',
            'sourceSummary': {'power': len(power), 'carbon': len(questions)-len(power),
                              'missingPowerIds': [f'power-{n:04d}' for n in range(1,1201) if f'power-{n:04d}' not in ids]}}
    bank['version'] = '2026-11-30-' + hashlib.sha256(json.dumps(bank, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:12]
    (DATA / 'bank.json').write_text(json.dumps(bank, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    audit = {'total': len(questions), 'power': len(power), 'carbon': len(questions)-len(power),
             'explained': len(questions)-len(missing), 'missingExplanations': missing,
             'missingPowerIds': bank['sourceSummary']['missingPowerIds'],
             'uniqueIds': len(set(ids)), 'types': dict(Counter(q['type'] for q in questions)),
             'normalizedJudgmentIds': normalized_types,
             'questionIssues': [q['id'] for q in questions if q['verification'] == 'question_issue'],
             'courses': courses, 'sources': sources, 'version': bank['version']}
    (DATA / 'bank-audit.json').write_text(json.dumps(audit, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({
        'total': audit['total'], 'power': audit['power'], 'carbon': audit['carbon'],
        'explained': audit['explained'], 'missingExplanations': len(missing),
        'missingPowerIds': audit['missingPowerIds'], 'types': audit['types'],
        'questionIssues': len(audit['questionIssues']), 'version': bank['version'],
    }, ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--require-complete', action='store_true')
    build(parser.parse_args().require_complete)
