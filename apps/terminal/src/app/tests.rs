//! Whole-session tests: keys in, screen text and database changes out.

use super::{App, Control, Ctx};
use crate::net::Key;
use crate::store::Store;
use crate::ui::Size;

fn seeded_store() -> Store {
    let store = Store::open_in_memory().unwrap();
    let mut sql = String::from(
        "INSERT INTO groupings (id, taxonomy, name, revision, parent_id) VALUES
           ('A', 'module', 'Chassis', 0, NULL),
           ('A01', 'subassembly', 'Tracks', 0, 'A'),
           ('A01-001', 'group', 'Grousers', 0, 'A01');",
    );
    for i in 1..=9 {
        sql += &format!(
            "INSERT INTO parts (code, group_id, part, name, qty_per_build)
             VALUES ('A01-001-00{i}', 'A01-001', '0{i}', 'Grouser {i}', 12);"
        );
    }
    store.execute_batch(&sql).unwrap();
    store
}

fn start(store: &Store, cols: usize, rows: usize) -> App<'_> {
    let mut app = App::new(
        Ctx {
            store,
            system_name: "SNOWCAT",
        },
        Size { cols, rows },
    );
    app.start();
    app
}

fn type_text(app: &mut App, text: &str) {
    for ch in text.chars() {
        app.key(if ch == '\r' {
            Key::Enter
        } else {
            Key::Char(ch)
        });
    }
}

fn press(app: &mut App, keys: &[Key]) {
    for &k in keys {
        app.key(k);
    }
}

fn screen(app: &App) -> String {
    app.lines().join("\n")
}

fn on_hand(store: &Store, code: &str) -> i64 {
    store.part(&code.parse().unwrap()).unwrap().unwrap().on_hand
}

#[test]
fn shows_the_menu_within_a_26x16_handheld_screen() {
    let store = seeded_store();
    let app = start(&store, 26, 16);
    assert_eq!(app.lines().len(), 16);
    assert!(app.lines().iter().all(|l| l.len() <= 26));
    assert!(screen(&app).contains("PARTS MENU"));
    assert!(screen(&app).contains(" 3. Adjust stock"));
}

#[test]
fn uses_the_wide_layout_after_a_resize() {
    let store = seeded_store();
    let mut app = start(&store, 26, 16);
    app.resize(Size { cols: 80, rows: 24 });
    assert_eq!(app.lines().len(), 24);
    assert!(screen(&app).contains("Parts Main Menu"));
    assert!(screen(&app).contains("SNOWCAT"));
}

#[test]
fn opens_a_part_from_a_scan_on_the_menu() {
    let store = seeded_store();
    let mut app = start(&store, 26, 16);
    type_text(&mut app, "a01-001-003\r");
    let s = screen(&app);
    assert!(s.contains("DISPLAY PART"));
    assert!(s.contains("Grouser 3"));
    assert!(s.contains("Grousers"));
}

#[test]
fn reports_unknown_commands() {
    let store = seeded_store();
    let mut app = start(&store, 26, 16);
    app.take_output();
    type_text(&mut app, "FOO\r");
    assert_eq!(app.lines()[14], "Command FOO not found.");
    assert!(app.take_output().contains(&0x07));
}

#[test]
fn pages_the_part_list_and_opens_an_option() {
    let store = seeded_store();
    let mut app = start(&store, 26, 16);
    type_text(&mut app, "1\r");
    assert!(screen(&app).contains("WORK WITH PARTS"));
    assert!(screen(&app).contains("More..."));
    press(&mut app, &[Key::PageDown]);
    assert!(screen(&app).contains("A01-001-005"));
    assert!(!screen(&app).contains("A01-001-001"));
    press(&mut app, &[Key::Tab]);
    type_text(&mut app, "5\r");
    assert!(screen(&app).contains("DISPLAY PART"));
    assert!(screen(&app).contains("Grouser 5"));
    press(&mut app, &[Key::F(2)]);
    assert!(screen(&app).contains("WORK WITH PARTS"));
}

#[test]
fn filters_the_list_by_search_text() {
    let store = seeded_store();
    let mut app = start(&store, 80, 24);
    type_text(&mut app, "WRKPRT\r");
    type_text(&mut app, "Grouser 7\r");
    let s = screen(&app);
    assert!(s.contains("A01-001-007"));
    assert!(!s.contains("A01-001-001"));
    assert!(s.contains("Bottom"));
}

#[test]
fn receives_and_issues_stock_from_scans() {
    let store = seeded_store();
    let mut app = start(&store, 26, 16);
    type_text(&mut app, "3\r");
    type_text(&mut app, "A01-001-002\r");
    type_text(&mut app, "10\r");
    assert_eq!(app.lines()[14], "A01-001-002 0 -> 10");
    press(&mut app, &[Key::Tab, Key::Backspace]);
    type_text(&mut app, "I");
    press(&mut app, &[Key::BackTab]);
    type_text(&mut app, "A01-001-002\r");
    type_text(&mut app, "25\r");
    assert_eq!(app.lines()[14], "Only 10 on hand.");
    press(&mut app, &[Key::Backspace, Key::Backspace]);
    type_text(&mut app, "4\r");
    assert_eq!(on_hand(&store, "A01-001-002"), 6);
}

#[test]
fn returns_to_the_list_after_adjusting_a_listed_part() {
    let store = seeded_store();
    let mut app = start(&store, 26, 16);
    type_text(&mut app, "WRKPRT\r");
    press(&mut app, &[Key::Tab]);
    type_text(&mut app, "2\r");
    assert!(screen(&app).contains("ADJUST STOCK"));
    type_text(&mut app, "3\r");
    assert!(screen(&app).contains("WORK WITH PARTS"));
    assert_eq!(app.lines()[14], "A01-001-001 0 -> 3");
    let row = &app.lines()[5];
    assert!(
        row.contains("A01-001-001") && row.ends_with(" 3"),
        "{row:?}"
    );
}

#[test]
fn overtypes_the_action_without_clearing_it() {
    let store = seeded_store();
    store
        .set_on_hand(&"A01-001-001".parse().unwrap(), 10)
        .unwrap();
    let mut app = start(&store, 26, 16);
    type_text(&mut app, "ADJSTK A01-001-001\r");
    press(&mut app, &[Key::Up]);
    type_text(&mut app, "c");
    press(&mut app, &[Key::Down]);
    type_text(&mut app, "7\r");
    assert_eq!(on_hand(&store, "A01-001-001"), 7);
}

#[test]
fn rejects_letters_in_numeric_fields() {
    let store = seeded_store();
    let mut app = start(&store, 26, 16);
    type_text(&mut app, "ADJSTK A01-001-001\r");
    app.take_output();
    type_text(&mut app, "x");
    assert_eq!(app.take_output(), [0x07]);
}

#[test]
fn signs_off_with_f3_from_the_menu() {
    let store = seeded_store();
    let mut app = start(&store, 26, 16);
    type_text(&mut app, "1\r");
    assert_eq!(app.key(Key::F(3)), Control::Continue);
    assert!(screen(&app).contains("PARTS MENU"));
    assert_eq!(app.key(Key::F(3)), Control::Close);
    assert!(
        String::from_utf8(app.take_output())
            .unwrap()
            .ends_with("Signed off.\r\n")
    );
}

#[test]
fn tallies_a_scanned_pile_and_undoes_the_last_scan() {
    let store = seeded_store();
    let mut app = start(&store, 26, 16);
    type_text(&mut app, "4\r");
    assert!(screen(&app).contains("STOCK COUNT"));
    for code in ["A01-001-001", "A01-001-001", "A01-001-002", "A01-001-001"] {
        type_text(&mut app, &format!("{code}\r"));
    }
    assert_eq!(app.lines()[14], "A01-001-001 = 3  Grouser 1");
    assert!(app.lines()[4].contains("A01-001-001") && app.lines()[4].ends_with("3/0"));
    assert!(app.lines()[6].contains("A01-001-002") && app.lines()[6].ends_with("1/0"));

    press(&mut app, &[Key::F(4), Key::F(4)]);
    assert_eq!(app.lines()[14], "Undone: A01-001-002 = 0");
    assert!(app.lines()[4].ends_with("2/0"));
    assert!(app.lines()[6].trim().is_empty());
}

#[test]
fn ignores_scans_that_are_not_known_parts() {
    let store = seeded_store();
    let mut app = start(&store, 80, 24);
    type_text(&mut app, "STKCNT\r");
    type_text(&mut app, "hello\r");
    assert_eq!(app.lines()[22].trim_end(), "Not a part code: HELLO");
    type_text(&mut app, "Z99-999-999\r");
    assert_eq!(app.lines()[22].trim_end(), "Part Z99-999-999 not found.");
    assert!(screen(&app).contains("(Nothing scanned)"));
    press(&mut app, &[Key::F(10)]);
    assert_eq!(app.lines()[22].trim_end(), "Nothing scanned.");
}

#[test]
fn ends_the_count_and_updates_only_the_marked_parts() {
    let store = seeded_store();
    let mut app = start(&store, 80, 24);
    type_text(&mut app, "4\r");
    type_text(&mut app, "A01-001-001\rA01-001-001\rA01-001-002\r");
    press(&mut app, &[Key::F(10)]);
    assert!(screen(&app).contains("1=Update on hand"));
    type_text(&mut app, "1\r");
    assert_eq!(on_hand(&store, "A01-001-001"), 2);
    assert_eq!(on_hand(&store, "A01-001-002"), 0);
    assert_eq!(app.lines()[22].trim_end(), "1 part updated.");
    assert!(!screen(&app).contains("A01-001-001"));

    type_text(&mut app, "1\r");
    assert_eq!(on_hand(&store, "A01-001-002"), 1);
    assert!(screen(&app).contains("Parts Main Menu"));
    assert_eq!(app.lines()[22].trim_end(), "1 part updated.");
}

#[test]
fn resumes_scanning_from_review_with_the_tally_kept() {
    let store = seeded_store();
    let mut app = start(&store, 26, 16);
    type_text(&mut app, "4\rA01-001-003\r");
    press(&mut app, &[Key::F(10), Key::F(2)]);
    assert_eq!(app.lines()[14], "Count resumed.");
    type_text(&mut app, "A01-001-003\r");
    assert!(app.lines()[4].ends_with("2/0"));
}

#[test]
fn warns_before_exit_drops_an_unsaved_count() {
    let store = seeded_store();
    let mut app = start(&store, 26, 16);
    type_text(&mut app, "4\rA01-001-001\r");
    press(&mut app, &[Key::F(3)]);
    assert!(screen(&app).contains("STOCK COUNT"));
    assert_eq!(app.lines()[14], "Not saved. F3 again exits.");
    press(&mut app, &[Key::F(3)]);
    assert!(screen(&app).contains("PARTS MENU"));
    assert_eq!(on_hand(&store, "A01-001-001"), 0);
}

fn status(store: &Store, code: &str) -> String {
    store.part(&code.parse().unwrap()).unwrap().unwrap().status
}

#[test]
fn marks_a_part_completed_once_on_hand_covers_a_build() {
    let store = seeded_store();
    let mut app = start(&store, 26, 16);
    type_text(&mut app, "3\rA01-001-001\r11\r");
    assert_eq!(status(&store, "A01-001-001"), "planned");
    type_text(&mut app, "A01-001-001\r1\r");
    assert_eq!(on_hand(&store, "A01-001-001"), 12);
    assert_eq!(status(&store, "A01-001-001"), "completed");

    // Dropping below a build again leaves it completed.
    press(&mut app, &[Key::Tab, Key::Backspace]);
    type_text(&mut app, "I");
    press(&mut app, &[Key::BackTab]);
    type_text(&mut app, "A01-001-001\r5\r");
    assert_eq!(on_hand(&store, "A01-001-001"), 7);
    assert_eq!(status(&store, "A01-001-001"), "completed");
}

fn add_location(store: &Store, id: &str, name: &str) {
    store
        .execute_batch(&format!(
            "INSERT INTO locations (id, name) VALUES ('{id}', '{name}');"
        ))
        .unwrap();
}

fn location_of(store: &Store, code: &str) -> Option<String> {
    store
        .part(&code.parse().unwrap())
        .unwrap()
        .unwrap()
        .location
        .map(|l| l.id.to_string())
}

#[test]
fn fits_the_menu_on_the_smallest_screen() {
    let store = seeded_store();
    let app = start(&store, 20, 14);
    let s = screen(&app);
    assert!(s.contains(" 5. Put away"));
    assert!(s.contains("90. Sign off"));
    assert!(s.contains("===>"));
}

#[test]
fn puts_parts_away_after_scanning_a_location() {
    let store = seeded_store();
    add_location(&store, "LOC-0001", "Box 1");
    add_location(&store, "LOC-0002", "Box 2");
    let mut app = start(&store, 26, 16);

    // A location label on the menu opens put-away into it.
    type_text(&mut app, "loc-0001\r");
    assert!(screen(&app).contains("PUT AWAY"));
    assert!(screen(&app).contains("Box 1"));
    type_text(&mut app, "A01-001-002\r");
    assert_eq!(app.lines()[14], "A01-001-002 -> LOC-0001");
    assert_eq!(location_of(&store, "A01-001-002").as_deref(), Some("LOC-0001"));

    // Another location switches where parts go.
    type_text(&mut app, "LOC-0002\r");
    type_text(&mut app, "A01-001-002\r");
    type_text(&mut app, "A01-001-003\r");
    assert_eq!(location_of(&store, "A01-001-002").as_deref(), Some("LOC-0002"));
    assert!(screen(&app).contains("Grouser 3"));

    // Undo puts the last part back where it was (nowhere).
    press(&mut app, &[Key::F(4)]);
    assert_eq!(location_of(&store, "A01-001-003"), None);
    press(&mut app, &[Key::F(4)]);
    assert_eq!(location_of(&store, "A01-001-002").as_deref(), Some("LOC-0001"));
}

#[test]
fn asks_for_a_location_before_parts() {
    let store = seeded_store();
    let mut app = start(&store, 26, 16);
    type_text(&mut app, "5\r");
    type_text(&mut app, "A01-001-001\r");
    assert_eq!(app.lines()[14], "Scan a location first.");
    type_text(&mut app, "LOC-0404\r");
    assert_eq!(app.lines()[14], "No location LOC-0404.");
    assert_eq!(location_of(&store, "A01-001-001"), None);
}

#[test]
fn shows_a_parts_location() {
    let store = seeded_store();
    add_location(&store, "LOC-0007", "Shelf 2");
    store
        .execute_batch("UPDATE parts SET location_id = 'LOC-0007' WHERE code = 'A01-001-004';")
        .unwrap();
    let mut app = start(&store, 80, 24);
    type_text(&mut app, "A01-001-004\r");
    assert!(screen(&app).contains("Shelf 2 LOC-0007"));
}

