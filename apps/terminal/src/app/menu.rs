use super::command::Command;
use super::screen::{Action, Ctx, Outcome, Screen};
use crate::ui::layout::header;
use crate::ui::{Canvas, Field, Form, Style};

const ITEMS: [(&str, &str); 6] = [
    ("1", "Work with parts"),
    ("2", "Display part"),
    ("3", "Adjust stock"),
    ("4", "Stock count"),
    ("5", "Put away"),
    ("90", "Sign off"),
];

/// PRTMNU: the main menu, with a command line that also takes scans.
pub struct Menu;

impl Screen for Menu {
    fn keys(&self) -> &'static [&'static str] {
        &["F3=Exit"]
    }

    fn draw(&mut self, c: &mut Canvas, ctx: &Ctx) {
        let narrow = c.narrow();
        let title = if narrow {
            "PARTS MENU"
        } else {
            "Parts Main Menu"
        };
        header(c, "PRTMNU", title, ctx.system_name);
        let prompt = if narrow {
            "Select one of:"
        } else {
            "Select one of the following:"
        };
        // Narrow screens start a row higher, so six items and the command
        // line fit a 14-row handheld.
        let (prompt_row, first, width) = if narrow { (2, 3, 2) } else { (3, 5, 5) };
        c.text(prompt_row, 0, prompt, Style::Normal);
        for (i, (n, label)) in ITEMS.iter().enumerate() {
            c.text(
                first + i,
                0,
                &format!("{n:>width$}. {label}"),
                Style::Normal,
            );
        }
        let rows = c.rows();
        let hint = if narrow {
            "Selection or scan"
        } else {
            "Selection, command or part code"
        };
        // The hint gives way on short screens; the ===> line stays.
        if rows - 5 >= first + ITEMS.len() {
            c.text(rows - 5, 0, hint, Style::Normal);
        }
        c.text(rows - 4, 0, "===>", Style::Normal);
        c.field(Field::new("cmd", rows - 4, 5, c.cols() - 6).max(80));
    }

    fn handle(&mut self, action: Action, ctx: &Ctx, form: &mut Form) -> Outcome {
        let input = form.get("cmd").trim();
        if action != Action::Enter || input.is_empty() {
            return Ok(None);
        }
        match input.parse::<Command>() {
            Ok(command) => {
                form.set("cmd", "");
                command.open(ctx).map(Some)
            }
            Err(err) => {
                form.error(err.to_string());
                Ok(None)
            }
        }
    }
}
