# Screens and the API

Where each of the API's 46 endpoints is used in the web application. The browser calls the API under `/api`, and the web server passes those calls on.

A new endpoint gets a row here. If no page needs it yet, the row says so.

## Finding a flight

| Endpoint                            | Page                                                                                |
| ----------------------------------- | ----------------------------------------------------------------------------------- |
| `GET /flights/airports/suggestions` | Every airport field: `/`, `/search`, `/destinations`, `/status`                     |
| `GET /search/flights`               | `/search` with one date; `/book`, for the price of the party                        |
| `GET /search/round-trip`            | `/search` with a return date                                                        |
| `GET /search/flexible`              | `/search?dates=flexible`: the best flight of each day                               |
| `GET /flights`                      | `/status`: every flight on a route that day, also those that left or were cancelled |
| `GET /flights/:id`                  | `/flights/[id]`; also `/book` and `/bookings/[reference]`                           |

`/` and `/destinations` do not search themselves. They fill in the route and open `/search`.

## Booking and travelling

| Endpoint                             | Page                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------- |
| `POST /bookings`                     | `/book`                                                                   |
| `GET /bookings`                      | `/bookings`                                                               |
| `GET /bookings/:reference`           | `/bookings/[reference]`, `/bookings/[reference]/pay`, `/tickets/[number]` |
| `POST /bookings/:reference/cancel`   | `/bookings/[reference]`                                                   |
| `POST /bookings/:reference/payments` | `/bookings/[reference]/pay`                                               |
| `GET /bookings/:reference/receipt`   | `/bookings/[reference]`                                                   |
| `GET /bookings/:reference/tickets`   | `/bookings/[reference]`, `/tickets/[number]`                              |
| `GET /tickets/:number`               | `/tickets/[number]`                                                       |
| `GET /tickets/:number/print`         | `/tickets/[number]`                                                       |

## The account

| Endpoint                               | Page                                                            |
| -------------------------------------- | --------------------------------------------------------------- |
| `POST /users/register`                 | `/register`                                                     |
| `POST /users/sign-in`                  | `/sign-in`, and `/register` once the account exists             |
| `POST /users/sign-out`                 | The header                                                      |
| `POST /users/password-reset`           | `/forgot-password`, linked from `/sign-in`                      |
| `POST /users/password-reset/confirm`   | `/reset-password`, opened from the email                        |
| `GET /users/me`                        | The header, and every page that needs an account                |
| `PATCH /users/me`                      | `/account`                                                      |
| `PATCH /users/me/password`             | `/account`                                                      |
| `GET /users/me/saved-travelers`        | `/account/travelers`, `/book`                                   |
| `POST /users/me/saved-travelers`       | `/account/travelers`                                            |
| `PATCH /users/me/saved-travelers/:id`  | `/account/travelers`                                            |
| `DELETE /users/me/saved-travelers/:id` | `/account/travelers`                                            |
| `GET /notifications`                   | `/account/notifications`; the number beside Inbox in the header |
| `PATCH /notifications/:id/read`        | `/account/notifications`                                        |
| `POST /notifications/read-all`         | `/account/notifications`                                        |
| `GET /notifications/preferences`       | `/account/notifications`                                        |
| `PUT /notifications/preferences/:type` | `/account/notifications`                                        |

## Administration

| Endpoint                                 | Page                                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| `GET /health`                            | `/admin`: whether the service and its database answer                      |
| `GET /admin/flights`                     | `/admin`, `/admin/flights`                                                 |
| `POST /admin/flights`                    | `/admin/flights/new`                                                       |
| `POST /admin/flights/recurring`          | `/admin/flights/recurring`                                                 |
| `GET /admin/flights/:id/load`            | `/admin/flights/[id]`                                                      |
| `GET /admin/flights/:id/manifest`        | `/admin/flights/[id]`                                                      |
| `PATCH /admin/flights/:id/status`        | `/admin/flights/[id]`                                                      |
| `POST /admin/flights/:id/cancel`         | `/admin/flights/[id]`                                                      |
| `PUT /admin/flights/:id/capacity/:cabin` | `/admin/flights/[id]`                                                      |
| `PUT /admin/flights/:id/fares/:cabin`    | `/admin/flights/[id]`                                                      |
| `GET /admin/airports`                    | `/admin/airports`                                                          |
| `GET /admin/airports/:code`              | `/admin/airports`: the latest values when an airport is opened for editing |
| `PUT /admin/airports/:code`              | `/admin/airports`                                                          |
| `DELETE /admin/airports/:code`           | `/admin/airports`                                                          |
| `GET /admin/audit`                       | `/admin/audit`, `/admin`                                                   |
| `POST /users/admins`                     | `/admin/admins`                                                            |
