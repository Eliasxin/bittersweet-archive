import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

file = Path(__file__).resolve().parents[1] / 'scripts' / 'sync_notion.py'
spec = importlib.util.spec_from_file_location('double_shuffle_sync', file)
sync = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sync)


def example_page(visible=True, status='已發佈', related='a'*32, slug='last_patient'):
    return {'id': 'b'*32, 'properties': {
        '網站公開': {'type': 'checkbox', 'checkbox': visible},
        '發布狀態': {'type': 'select', 'select': {'name': status}},
        '所屬作品': {'type': 'relation', 'relation': [{'id': related}]},
        'Name': {'type':'title', 'title':[{'plain_text':'最後一名病人'}]},
        '網站章節識別碼': {'type':'rich_text','rich_text':[{'plain_text':slug}]},
        '章節順序': {'type':'number','number':1},
        '閱讀分級': {'type':'select','select':{'name':'一般'}},
        'CP／配對': {'type':'multi_select','multi_select':[{'name':'范姜睿臣 × 范維夏'}]},
    }}


class ExportSafety(unittest.TestCase):
    def test_correct_relation(self):
        self.assertTrue(sync.is_public_page(example_page(), 'a'*32))
        self.assertFalse(sync.is_public_page(example_page(related='c'*32), 'a'*32))

    def test_only_published_and_checked(self):
        self.assertFalse(sync.is_public_page(example_page(visible=False), 'a'*32))
        self.assertFalse(sync.is_public_page(example_page(status='草稿'), 'a'*32))

    def test_no_relation_not_public(self):
        page = example_page()
        page['properties'].pop('所屬作品')
        self.assertFalse(sync.is_public_page(page, 'a'*32))

    def test_bad_slug_rejected(self):
        with patch.object(sync, 'body_blocks', return_value=[{'type':'paragraph','runs':[{'text':'正文'}]}]):
            with self.assertRaises(ValueError):
                sync.exported_chapter(example_page(slug='../hello'))

    def test_chapter_export_metadata(self):
        with patch.object(sync, 'body_blocks', return_value=[{'type':'paragraph','runs':[{'text':'第一段'}]},{'type':'paragraph','runs':[{'text':'第二段'}]}]):
            row=sync.exported_chapter(example_page())
        self.assertEqual(row['id'], 'last_patient')
        self.assertEqual(row['title'], '最後一名病人')
        self.assertEqual(row['rating'], '一般')
        self.assertEqual(row['cp'], ['范姜睿臣 × 范維夏'])
        self.assertNotIn('notion_page_id', row)

    def test_music_metadata(self):
        page = example_page()
        page['properties'].update({
            '音樂連結': {'type':'url', 'url':'https://youtu.be/3O6LTk8Kct0?si=abc'},
            '音樂名稱': {'type':'rich_text', 'rich_text':[{'plain_text':'告五人－癒合'}]},
            '循環播放': {'type':'checkbox', 'checkbox':True},
        })
        with patch.object(sync, 'body_blocks', return_value=[{'type':'paragraph','runs':[{'text':'正文'}]}]):
            self.assertEqual(sync.exported_chapter(page)['soundtrack'], {'title':'告五人－癒合','videoId':'3O6LTk8Kct0','loop':True})
            page['properties']['循環播放']['checkbox'] = False
            self.assertFalse(sync.exported_chapter(page)['soundtrack']['loop'])
            page['properties']['音樂名稱']['rich_text'] = []
            self.assertEqual(sync.exported_chapter(page)['soundtrack']['title'], '本篇閱讀配樂')
            page['properties']['音樂連結']['url'] = None
            self.assertIsNone(sync.exported_chapter(page)['soundtrack'])

    def test_youtube_formats(self):
        for url in ('https://www.youtube.com/watch?v=3O6LTk8Kct0&list=abc', 'https://youtu.be/3O6LTk8Kct0', 'https://music.youtube.com/watch?v=3O6LTk8Kct0', 'https://www.youtube.com/shorts/3O6LTk8Kct0'):
            self.assertEqual(sync.youtube_video_id(url), '3O6LTk8Kct0')
        for url in ('https://evil.test/watch?v=3O6LTk8Kct0', 'https://youtube.com.evil.test/watch?v=3O6LTk8Kct0', 'https://www.youtube.com/playlist?list=abc', 'javascript:alert(1)', 'https://www.youtube.com/watch?v=bad', ''):
            self.assertIsNone(sync.youtube_video_id(url))

    def test_unsupported_block_rejected(self):
        with patch.object(sync, 'pages', return_value=[{'type': 'image', 'image': {}}]):
            with self.assertRaises(ValueError):
                sync.body_text('b'*32)

    def test_missing_body_rejected(self):
        with patch.object(sync, 'body_blocks', return_value=[]):
            with self.assertRaises(ValueError):
                sync.exported_chapter(example_page())

    def test_rich_format(self):
        blocks = [{'type':'paragraph','paragraph':{'rich_text':[{'type':'text','plain_text':'文字','annotations':{'bold':True,'italic':True,'underline':True,'strikethrough':True,'code':True,'color':'red_background'},'href':'https://example.com'}]}}, {'type':'paragraph','paragraph':{'rich_text':[]}}, {'type':'divider','divider':{}}]
        with patch.object(sync, 'pages', return_value=blocks):
            row = sync.exported_chapter(example_page())
        self.assertEqual(row['blocks'][0]['runs'][0], {'text':'文字','bold':True,'italic':True,'underline':True,'strikethrough':True,'code':True,'color':'red_background','href':'https://example.com'})
        self.assertEqual(row['blocks'][1]['runs'], [])
        self.assertEqual(row['blocks'][2]['type'], 'divider')
        self.assertNotIn('id', row['blocks'][0])

    def test_unsafe_links(self):
        for url in ('javascript:alert(1)', 'https://www.notion.so/private', 'https://example.notion.site/private'):
            self.assertNotIn('href', sync.rich_runs([{'type':'text','plain_text':'x','href':url}])[0])

    def test_single_data_source_lookup(self):
        with patch.dict('os.environ', {'NOTION_DATA_SOURCE_ID': ''}):
            with patch.object(sync, 'notion', return_value={'data_sources': [{'id': 'c'*32}]}):
                self.assertEqual(sync.resolve_data_source('d'*32), 'c'*32)

    def test_multiple_sources_raises(self):
        with patch.dict('os.environ', {'NOTION_DATA_SOURCE_ID': ''}):
            with patch.object(sync, 'notion', return_value={'data_sources': [{'id': 'a'*32}, {'id':'b'*32}]}):
                with self.assertRaises(RuntimeError):
                    sync.resolve_data_source('d'*32)


if __name__ == '__main__':
    unittest.main()
